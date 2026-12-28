# Production Configuration Inventory

**Current account state is not verified in this session.** A historical Deploy run (`48047251948`)
skipped steps 6–8 and reported `FIREBASE_SERVICE_ACCOUNT` absent at that time. The GitHub Actions-secrets
API returned HTTP 403 during this review, so the current secret state is unknown. The Deploy workflow is
now manual-dispatch only: a push or merge to `main` cannot deploy; production requires an explicit
`confirm_production` input. No deployment was initiated here.

This document never contains a value. It contains names, purposes, owners and verification commands,
because a value in a document is a leaked value. To check a value, use the verify command — each one
prints presence or shape, never the secret.

---

## 1. The two mechanisms, and why the distinction matters

Firebase offers two different places to put configuration, and confusing them is what produced
finding **S-1**:

| Mechanism | What it is for | Where it lives | Does the CLI prompt? | Fails deploy if absent? |
|---|---|---|---|---|
| **Secret** (`defineSecret`) | A credential. Compromise is harmful. | Google **Secret Manager** | Yes, on `secrets:set` | No — the function deploys and reads an empty string |
| **Parameter** (`defineString`) | Ordinary configuration. Public or at least non-sensitive. | **`functions/.env`**, or the deploy-time prompt | Yes, at `firebase deploy` | No, unless given a validation regex and no default |
| **Repository variable** | CI-only plumbing, e.g. a value the workflow must inject into `.env` | GitHub **Actions variables** | n/a | Yes, if the workflow step asserts it |

`UGATEXT_SENDER_ID` is the second kind. It is **not a secret**: it appears in the `sender` field of every
SMS a worker receives, so anyone holding a handset already knows it. Putting it in Secret Manager would
be worse than putting it in a variable, because it would imply a confidentiality it does not have and
hide it from the review that a compliance-relevant value deserves.

**Why S-1 happened.** The code read `process.env.UGATEXT_SENDER_ID` directly, which is neither
mechanism. Nothing set it: it was not a secret, so `secrets:set` was never run for it; it was not a
parameter, so `firebase deploy` never prompted for it; and `deploy.yml` never wrote `functions/.env`.
On a CI checkout that file does not exist (it is gitignored), so the value was `""`, `loadUgaTextConfig`
returned `null`, and every UgaText send was skipped while every credential was correct.

---

## 2. Secrets (Google Secret Manager)

Set with `firebase functions:secrets:set <NAME>`. **Each command prompts** — never pass the value as an
argument, because an argument lands in shell history and the process list.

| Name | Purpose | Mounted by | Configured? | Verify presence without exposing the value |
|---|---|---|---|---|
| `UGATEXT_CLIENT_ID` | UgaText API identity | `sendOtp`, `verifyOtp`, `monitorSmsWallet`, `sweepSmsStatus`, `sendPendingSms`, `getSmsMessagingOverview`, `sweepDispatchWindows`, `onJobCreated`, `onSosIncidentCreated` | **Not configured** | `gcloud secrets versions list UGATEXT_CLIENT_ID --project skills-exchange-f9189` (lists versions, not contents) |
| `UGATEXT_CLIENT_SECRET` | UgaText API credential | same set | **Not configured** | same, with `_SECRET` |
| `UGATEXT_WEBHOOK_SECRET` | HMAC key for `X-UgaText-Signature`; also the fallback for `OPPORTUNITY_REF_SECRET` | `ugatextWebhook`, `ugatextInbound`, `sweepDispatchWindows` | **Not configured** | `gcloud secrets versions list UGATEXT_WEBHOOK_SECRET --project skills-exchange-f9189` |
| `AFRICASTALKING_API_KEY` | Legacy provider — **still a live fallback** | `sendOtp`, `verifyOtp`, `onJobCreated`, `onSosIncidentCreated` | Unknown (predates this work) | `gcloud secrets versions list AFRICASTALKING_API_KEY ...` |
| `AFRICASTALKING_USERNAME` | Legacy provider | same | Unknown | same |
| `GEMINI_API_KEY` | Voice transcription | `transcribeVoiceJob`, and the transcription trigger | Out of scope here | same |

**A secret that is set but not mounted reads as `""`, not as an error** — the function sees an empty
string and continues. `scripts/check_secret_mounting.mjs` exists solely to make that class impossible;
it passes, and it has a selftest.

---

## 3. Parameters (deployed via `functions/.env`)

| Name | Purpose | Mounted / read by | Configured? | Verify |
|---|---|---|---|---|
| `UGATEXT_SENDER_ID` | The UgaText-**approved** sender identity. 3–11 alphanumeric. | every function that can send UgaText, via `ugatextProviderFromSecrets()` | **Not configured** | `gh variable list --repo oloyaisaac/skills-exchange` → `UGATEXT_SENDER_ID`; or the `preflight` job on the next Deploy run |
| `SMS_PROVIDER_EXPECTED` | Declares intent. With `ugatext` set, "not configured" becomes a recorded fault instead of a log line. | `reportConfigurationFaults`, called from the three scheduled sweeps | **Not configured** (defaults to `ugatext` in the deploy step) | `gh variable list` |

The Deploy workflow writes both into `functions/.env` from **repository variables**, because a CI
checkout has no `.env`. It then deletes the file in a `finally` step so it cannot reach an artefact.

**Do not invent a sender ID.** If you do not have an approved one, the deployment is not ready — the
preflight job reports `present, MALFORMED` for anything outside `[A-Za-z0-9]{3,11}`, and the provider
itself returns `SENDER_ID_NOT_APPROVED` (403).

---

## 4. Ordinary runtime environment variables

These are read with `process.env` and are **not** secrets. They are set on the Cloud Function's own
environment (console: Cloud Functions → the function → Edit → Runtime environment variables), or left
at their code default.

| Name | Default | Effect if unset |
|---|---|---|
| `UGATEXT_OTP_ENABLED` | unset | OTP stays on Africa's Talking. Must be the literal `"true"` — a half-set value is deliberately not read as "on". |
| `UGATEXT_OTP_SERVICE_ID` | `default` | Uses the account's default Verify Service. Set it explicitly in production so login and password-reset can be separated later. |
| `UGATEXT_OTP_TEST_MODE` | unset | Not "true" ⇒ live mode. **Must never be `true` in production**: it makes the provider accept `123456` as a valid code. |
| `SOS_DISPATCH_NUMBERS` | unset | SOS alert has no platform recipients; only the raiser's backup contact can be reached. |
| `SMS_DISTRICT_ALERT_ENABLED` | unset (off) | Legacy district-wide SMS is suppressed unless this is explicitly `true` **and** the server-owned job dispatch consent is `true`. New client jobs omit that field until their owner opts in; use the scored dispatcher as the notification path. |
| `LEGACY_SMS_FALLBACK_ENABLED` | `true` | See §6. |
| `OPPORTUNITY_REF_SECRET` | falls back to the webhook secret | Deep-link signing shares a key with the webhook — works, but two purposes on one key. |
| `DISPATCH_*`, `PII_SALT`, `PUBLIC_APP_URL`, `GS_STORAGE_BUCKET` | code defaults | Unrelated to messaging; listed so this inventory is complete. |

---

## 5. `FIREBASE_SERVICE_ACCOUNT` (the actual blocker)

A JSON service-account key, stored as a **GitHub Actions secret**, used only by `deploy.yml`.

| Property | Value |
|---|---|
| Purpose | Authenticate `firebase deploy` for rules, indexes and functions |
| Where it must be configured | GitHub → Settings → Secrets and variables → Actions → **Secrets** → `FIREBASE_SERVICE_ACCOUNT` |
| Project | `skills-exchange-f9189` (from `.firebaserc`) |
| Roles required | Firebase Rules Admin, Cloud Functions Admin, Service Account User, Cloud Datastore Index Admin |
| Current state | **Unknown** — the historical run `48047251948` found it absent then; current secret listing returned HTTP 403 in this review |
| Verify presence without exposing the value | `gh secret list --repo oloyaisaac/skills-exchange` — prints names and update times, never values |

Create it from a dedicated service account, **not** from your personal credentials, and download the key
once. Do not paste it into this chat, into a document, or into `.env`.

---

## 6. `LEGACY_SMS_FALLBACK_ENABLED` — recommendation

**Keep the default `true` for the first deployment, then set it to `false`.**

The reasoning, in the order it matters:

1. **While UgaText is unproven, AT is the only thing that can send.** Setting `false` before a verified
   UgaText delivery means a UgaText misconfiguration produces *no alert at all* — including SOS. The
   fallback is the safety net during exactly the period when the new provider is most likely to fail.
2. **Once a delivery is verified, the fallback becomes a liability.** Since MSG-029 a fallback send *is*
   costed and traced, so it is no longer invisible — but it still bills two providers for one platform,
   and it still means a UgaText outage is masked rather than noticed.
3. **It cannot be removed yet regardless.** `sendOtp`/`verifyOtp` still fall back to `createSmsSender`,
   so `AFRICASTALKING_*` must remain in Secret Manager until OTP has been cut over *and* verified.

So: deploy with `true`, complete the live send in §8 of the investigation report, then set
`LEGACY_SMS_FALLBACK_ENABLED=false` and re-run one alert to confirm UgaText carries it alone.

---

## 7. Verification commands (none reveal a value)

```bash
# Which secrets exist at all (names + versions, never contents)
gcloud secrets list --project skills-exchange-f9189 --format='table(name,createTime)'

# Which repository variables exist
gh variable list --repo oloyaisaac/skills-exchange

# Which Actions secrets exist (names only)
gh secret list --repo oloyaisaac/skills-exchange

# What the last deploy actually did -- the table in the job summary is authoritative
gh run list --workflow=deploy.yml --limit 1
gh run view <run-id>
```

The `preflight` job added in MSG-030 runs only after an owner manually dispatches `deploy.yml` and
prints the configuration state as a table. Pushes and merges to `main` do not invoke it or deploy.
Its `ready` output is `true` only when the service account, a shape-valid sender ID and both UgaText
credentials are present; that output alone is not deployment approval or live-service evidence.

---

## 8. What is still unverified

Presence is not validity. Having all six values shows a deployment *can* attempt; it proves nothing
about whether UgaText accepts them. Only §8 of the investigation report — one authorised live send and
one complete OTP cycle — moves a row from "configured" to "working".
