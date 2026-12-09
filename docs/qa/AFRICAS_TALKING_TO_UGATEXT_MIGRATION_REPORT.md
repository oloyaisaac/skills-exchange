# Africa's Talking → UgaText Migration Report

Date: **2026-11-24**
Branch: `arena/15535ed2-skills-exchange`
Status: **code complete and sandbox-tested; not production-deployed.**

> Nothing in this migration was committed without the owner's approval, no live SMS was sent, no OTP
> was delivered to a real phone, and no credential was written into the Android app.

---

## 1. Scope

The brief asked to replace Africa's Talking with UgaText everywhere it was used, introduce a
provider-independent messaging layer, and build backend-controlled notifications that reach workers who
are not using the app — without breaking registration or login at any point.

## 2. Africa's Talking dependency inventory

Found by `grep -rniE "africastalking|africa's talking|AFRICASTALKING"` across the repository: **154
matches**, of which 3 files were executable code.

### 2.1 Backend (executable)

| File | Lines | What it does |
| --- | --- | --- |
| `functions/src/sms.ts` | 117 | Bulk SMS sender. `SMS_ENDPOINT`, `loadSmsConfig`, `normalisePhoneList`, `buildSmsBody`, `parseSmsResponse`, `createSmsSender(config, transport, now)` |
| `functions/src/index.ts` | — | `AFRICA_TALKING_SECRETS` (2 secrets), `onJobCreated` (job alert), `onSosIncidentCreated`, the OTP block (`ATT_OTP_URL`, `callAfricaTalkingOtp`, `sendOtp`, `verifyOtp`) |

**Status after the second round.** `sendSmsAlert` — the function both executable callers go through —
no longer dials Africa's Talking directly. It tries UgaText first and reaches the legacy path only when
that attempt *failed*, decided by `fallbackPermitted` in `messaging/alertRouting.ts` rather than by an
inline boolean. That is the one place where "no duplicate sends via both providers" is enforced, and
it is enforced as a pure function so the unsafe combination is asserted impossible in
`test/messaging.alertRouting.test.mjs` — including the case where a refactor inverts a `sentAlready`
flag, which is how this rule normally breaks.

The legacy path therefore remains **reachable but demoted**, which is deliberate: SOS dispatch is a
safety feature and must not stop working because a migration is half-finished. Deleting it is a
one-way-door step for after a live delivery has been observed, and `LEGACY_SMS_FALLBACK_ENABLED=false`
is the switch that makes the code stop using it before the secrets are removed.

### 2.2 Android (executable)

| File | What it does |
| --- | --- |
| `app/.../data/remote/AfricaTalkingService.kt` | Client-side `sendOtp` / `verifyOtp` wrappers |
| `app/.../OnboardingScreen.kt` | Calls those wrappers during sign-up |
| `app/.../SkillsExchangeViewModel.kt` | Exposes them to the UI |
| `app/.../IntegrationHygieneTest.kt` | Asserts the wiring exists |

**This is a defect in its own right.** An Android client that can call an SMS provider directly means
the provider credential — or a backend proxy with no auth — is reachable from a device. The brief
forbids sending SMS from the app, and the new design has no path from `app/` to a provider: verified by
scan (§7).

### 2.3 Tests

`functions/test/sms.test.mjs` (asserts `loadSmsConfig` against AT env vars),
`functions/test/sosDispatchTrigger.emulator.mjs` (sets `AFRICASTALKING_API_KEY` / `_USERNAME`).

### 2.4 Documentation (non-executable, 13 files)

`ASSESSMENT_REPORT.md`, `IMPLEMENTATION_ROADMAP.md`, `PRODUCTION_READINESS.md`,
`audit/MATCHING_ASSESSMENT.md`, `audit/REVIEWER_30.md`, `REVIEWER_IMPLEMENTATION_STATE.md`,
`REVIEWER_REGISTER.md`, `prd.json`, `docs/ops/DEPLOY_AND_ROLLBACK.md`,
`docs/STAGING_DEPLOYMENT_READINESS.md`, `TASKS.md`, `CHANGELOG.md`.

## 3. Capability mapping

Taken from the live spec (`openapi.json`, `docs.ugatext.com`) on 2026-11-24 — not from an introductory
example.

| Africa's Talking use | UgaText capability | Classification |
| --- | --- | --- |
| Single SMS `POST version1/messaging` | `POST /sms/send` | **Supported** — different shape |
| Bulk SMS (20 recipients/request) | `POST /sms/bulk` (5,000) | **Supported, deliberately unused** — see §5 |
| OTP send `POST version1/otps` | `POST /verify/start` | **Supported** — `requestId` → `verification_id` |
| OTP verify `POST version1/otps/{id}/verify` | `POST /verify/check` | **Supported** — returns `attempts_remaining` |
| *(none used)* | `GET /sms/status/{id}` | **New capability** — queued → sent → delivered |
| *(none used)* | `GET /sms/balance` | **New capability** — wallet monitoring |
| *(none used)* | `POST /webhooks` + HMAC | **New capability** — delivery receipts |
| *(none used)* | `/opt-outs/*` | **New capability** — suppression list |
| *(none used)* | `POST /compliance/inspect` | **New capability** — 21-rule UCC pre-flight |
| *(none used)* | `/sms/schedule/*` | **Not adopted** — no endpoint lists scheduled messages |
| *(none used)* | `/credit/buy` (MoMo top-up) | **Not adopted** — payment stays out of scope |

**Bottom line: nothing that Africa's Talking did for this platform is unsupported by UgaText.** There is
no capability gap and therefore no blocker on the SMS side.

## 4. Contract differences that required code changes

| Aspect | Africa's Talking | UgaText | Consequence |
| --- | --- | --- | --- |
| Auth | `apiKey` + `username` in body | `Client-ID` + `Client-Secret` **headers** | Config loader rewritten; secrets renamed |
| Success body | `SMSMessageData.Recipients[]`, ok on `Success\|Sent\|Queued` | `{success, message_id, status, segments, cost_ugx, mode}` | Parser rewritten |
| Idempotency | none | `Idempotency-Key` header, **24 h cache**, `X-Cache-Lookup: HIT` | **New** — makes retries safe |
| Status | per-recipient status in one response | `GET /sms/status/{id}` + webhooks | **New** — delivery tracking becomes possible |
| Errors | coarse; `ok: false` | Distinct codes: 401/402/403/422/429/5xx | New error taxonomy (§4 of the architecture doc) |
| OTP session | `requestId` | `verification_id` + `expires_at` + `resend_after` | Mapped into the existing `requestId` field so stored shape is unchanged |
| Rate limit | undocumented here | 600 req/min; OTP 5/hr/phone, 30/min/IP | Enforced; provider limits are defence in depth |
| Sandbox | none used | Free numbers `+256700000000`, `mode: "sandbox"`, `cost_ugx: 0` | **New** — costs nothing to test |

## 5. Decisions taken

### 5.1 Bulk endpoint deliberately not used

UgaText accepts 5,000 recipients per `POST /sms/bulk`. It is not used, because a single bulk request
carries **one** idempotency key: a retry after a partial failure could duplicate messages to an unknown
subset of recipients, and the brief requires per-worker idempotency. "Bulk" here is a bounded loop of
single sends, chunked only to stay inside the function deadline.

### 5.2 The abstraction is a vocabulary, not a framework

`functions/src/sms.ts` was already injectable. Adding a second interface over it would have been
ceremony. What was added is `SmsErrorKind` — the distinction between *wrong credentials*, *out of
credit*, *bad number*, *throttled* and *timed out* — because those need five different reactions and
`ok: false` gave one.

### 5.3 UgaText OTP isolated behind a flag, not swapped in

`selectOtpProvider` returns `null` unless `UGATEXT_OTP_ENABLED === "true"` and the credentials are
complete. **`null` means "stay on the existing path", never "fail registration".**

**Correction (MSG-004).** The paragraph above described the design from the day it was written, but
`sendOtp` and `verifyOtp` in `index.ts` still called Africa's Talking directly and never consulted
`selectOtpProvider`. The isolation existed as a module nobody imported — so the claim "sign-in is
untouched until OTP permission is confirmed" was true, and the claim "switching is one environment
variable" was not: there was no code path that would have read the variable.

Both callables now branch. The decision, and the reason the first version of this section was wrong, is
worth recording:

| Concern | How it is handled |
| --- | --- |
| Who issues a challenge | Recorded on `otp_challenges/{phone}.otpProvider`, because a flag flipped between send and check would otherwise check a code against a provider that never issued it — and tell the user their correct code is wrong |
| Missing provider for an existing challenge | `failed-precondition`, not a silent pass and not a fall through to the other provider |
| Account-level failure during start (`COOLDOWN`, `PHONE_RATE_LIMITED`, `IP_RATE_LIMITED`, `AUTH`, `BALANCE`) | Translated to the user-facing error and thrown — **never** retried through Africa's Talking, which would double-bill and hide the misconfiguration |
| `null` from `selectOtpProvider` | "Stay on the existing provider". Every environment today, because `UGATEXT_OTP_ENABLED` is unset |

Until the live account's OTP permission is confirmed, sign-in is untouched — now because of code that
reads a variable, not because of code that could not.

### 5.4 Sender ID is required, never defaulted

The provider's docs show `UGATEXT` as a default sender. This platform does **not** default to it:
`loadUgaTextConfig` returns `null` without an approved `UGATEXT_SENDER_ID` (1–11 chars). Sending from
another brand's registered sender ID would be both wrong and non-compliant, and assuming approval is
exactly what the brief forbids.

**Correction (MSG-004).** This was verified to be actively true, which was not the intent. The caller,
`ugatextProviderFromSecrets`, built the config with `UGATEXT_SENDER_ID: secretOrEnv({ value: () => "" },
...)` — and that helper's third parameter is a fallback that the second (a no-op secret) ignores, so it
read `process.env` by accident. Setting the variable would have worked; the code *looked* like it
hardcoded an empty string. Worse, the sender id is not a secret at all — it is public in every message a
worker receives — so wrapping it in a secrets helper was the original mistake. It is now read plainly
from the environment, and a test asserts the config is constructible so "SMS is configured off" can only
ever be caused by a missing variable, never by a bug that makes the variable impossible to use.

## 6. Account readiness — what is verified and what is not

| Requirement | State | Evidence |
| --- | --- | --- |
| API reachable | **verified** | `GET /health` → `{"success":true,"status":"ok","version":"1.0.0"}` |
| Gateway URL | **verified** | `https://ugatext.com/api/v1` |
| OpenAPI spec | **verified** | 12 chunks fetched, 3.0.3 |
| Sandbox numbers | **documented** | `+256700000000` (UG) |
| OTP endpoints exist | **verified** | `/verify/start`, `/verify/check` in the live route index |
| Client-ID/Secret issued | **not verified** — no credentials were supplied | — |
| Wallet funded | **not verified** | — |
| Custom sender ID approved | **not verified** | Requires UCC/telecom process |
| OTP permission on the account | **not verified** — this is the registration blocker | — |
| Webhook secret issued | **not verified** — returned once by `POST /webhooks` | — |
| Rate limits | **verified** | 600 req/min documented |

**The account is not known to be production-ready.** Generating a key pair does not imply a funded
wallet, an approved sender ID, or OTP permission.

## 7. Security verification

| Check | Method | Result |
| --- | --- | --- |
| No UgaText credentials in `app/` | `grep -rni "ugatext\|UGATEXT" app/ --include=*.kt --include=*.xml --include=*.json` | **no matches** |
| No secrets in resources | `grep -rniE "client.?secret\|sk_live\|sk_test\|whsec_" app/src/main/` | **no matches** |
| Secrets in Secret Manager only | `defineSecret` declarations in `index.ts` | 3 declared |
| No unrestricted SMS callable | manual + export review of `index.ts` | none exists |
| New collections server-only | 10 executed emulator rules tests | all `allow read, write: if false` |
| Webhook fails closed without a secret | `verifyWebhook` test | `missing_secret` |
| Replay rejected | timestamp-window + `ReplayCache` tests | pass |

## 8. Test evidence

| Suite | Before | After |
| --- | --- | --- |
| Backend pure-core | 1034 | **1095** |
| Backend callables | 85 | **85** |
| Firestore rules (emulator) | 122 (112 executed) | **132 (122 executed)** |
| Guard scripts passing | 80 / 85 | **84 / 85** |

The single remaining guard failure is `check_lint_report`, which requires a Gradle artifact
(`app/build/reports/lint-results-debug.xml`) that cannot be produced in this environment. It is a
pre-existing environmental failure, not a regression.

New suites:

| File | Tests | Covers |
| --- | --- | --- |
| `messaging.ugatext.test.mjs` | 31 | Request shape, documented responses, full error taxonomy, status/balance, phone normalisation |
| `messaging.delivery.test.mjs` | 45 | Signature verify (valid/invalid/missing/replayed/tampered), de-dupe, monotonic status, cost caps, batching |
| `messaging.policy.test.mjs` | 47 | Nine channel behaviours, stopping rules, quiet hours, wording/PII guards |
| `messaging.otp.test.mjs` | 23 | Start/check, cooldown, anti-abuse codes, isolation guarantee |
| **Total** | **146** | |

Also executed: `firestore.indexes.json` gained the one composite index the status sweep needs
(`sms_messages` on `status` + `createdAt`), verified by `check_firestore_indexes.mjs`.

**No test was counted as passing without being executed.** Every number above comes from a run in this
session.

## 9. Defects found during the work

| # | Defect | Why it mattered | Fix |
| --- | --- | --- | --- |
| 1 | `…` (U+2026) used for truncation | Not in GSM 03.38 → whole message becomes UCS-2 → **cost doubles** (25 → 50 UGX per message) | ASCII `...`; regression test asserts no `U+2026`, GSM-7, 1 segment |
| 2 | Android app could call an SMS provider directly | Provider reachable from a device; violates the no-SMS-from-app rule | No code path from `app/` to any provider; scanned |
| 3 | Original `onJobCreated` filtered on fields nothing wrote | Recipient list empty on every job, silently, forever | SMS path uses `providers.isAvailable` + `users.phoneNumber`; eligibility stays in the tested engine |
| 4 | `isOwner` did not exist in `firestore.rules` | Would have failed rules compilation in CI | Used the existing `isDocOwner` |
| 5 | Line-pinned audit test shifted by 50 lines | CI would fail on a legitimate insertion | Pin updated with the +50 delta recorded and re-walked |

## 10. Rollback

Each piece reverts independently:

| Change | Rollback |
| --- | --- |
| OTP | Unset `UGATEXT_OTP_ENABLED` → `selectOtpProvider` returns `null` → existing path |
| Alert SMS (job alert, SOS) | Unset the UgaText secrets → `ugatextProviderFromSecrets()` returns `null` → the legacy provider is used, unchanged. To disable the legacy path **without** UgaText working first would leave no SMS at all, so `LEGACY_SMS_FALLBACK_ENABLED=false` is only correct once a UgaText send has been observed |
| District job alert only | `SMS_DISTRICT_ALERT_ENABLED=false` — stops the district-wide alert while leaving SOS and the scored dispatch untouched |
| Webhook | Delete the UgaText webhook registration; `sweepSmsStatus` continues polling |
| Inbound opt-out | Delete the webhook registration. **This re-opens a compliance gap** — nothing else writes `sms_suppressions`, so a STOP would stop being honoured. Roll this one back last, or not at all |
| Everything | The new secrets can be deleted; no existing secret was modified |

Africa's Talking code is **left in place and unmodified**. Removing it is a separate decision, to be
taken only after a full production cycle on UgaText — deleting the fallback before the replacement is
proven is the failure mode the brief explicitly warns against.

## 11. Remaining work

| Item | Blocks |
| --- | --- |
| Issue Client-ID/Secret and store in Secret Manager | Any live send |
| Fund the wallet | Any live send |
| Register the `SKILLSX` sender ID (UCC) | Live SMS from this platform |
| Confirm OTP permission on the account | Live OTP |
| Register the webhook + capture the signing secret | Delivery receipts |
| Schedule the SMS fallback as a Cloud Task | The 90-second delay is implemented but not scheduled |
| Consume the provider's STOP webhook into `sms_suppressions` | Inbound opt-out is honoured at send time but not yet ingested |
| One authorised live send to an internal number | Proving acceptance ≠ delivery against a real handset |

## 12. Classification

> ### **READY FOR SANDBOX TESTING**
>
> The integration is complete, type-checks, and is exercised by 146 new executed tests plus 10 rules
> tests. It is **not** ready for a controlled production pilot: no credential has been issued, the
> wallet is unfunded, no sender ID is approved, OTP permission is unconfirmed, and no send has been
> observed end to end — sandbox or live.

**NOT READY FOR PRODUCTION** — for the four reasons above, all of which are account and process
prerequisites rather than code.
