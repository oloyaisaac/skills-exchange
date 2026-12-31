# Deployment Checklist — Skills Exchange, first production deploy

**Nothing in this document has been executed. Do not deploy until you authorise it.**

Every step that only you can do is marked **OWNER**. Every step that can be verified from a command is
given with its command, so "done" is a result rather than an assertion. No step asks you to paste a
secret into chat, a document, or source.

---

## 0. What "ready to deploy" means here

`preflight.ready: true` is an input-completeness signal, not deployment authorization or proof that
Firebase is live. It means the preflight saw the service-account secret, a shape-valid sender ID, and
both UgaText API credentials. The owner must still authorize the exact commit and target; production
also requires the separate `confirm_production=true` dispatch input.

| Input | State now | Where it goes |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | **unknown in this session** (the GitHub Actions secrets API returned 403) | GitHub Actions **secret** |
| `UGATEXT_SENDER_ID` | **missing** | GitHub Actions **variable** |
| `UGATEXT_CLIENT_ID` | **missing** | Google Secret Manager |
| `UGATEXT_CLIENT_SECRET` | **missing** | Google Secret Manager |

These are the workflow's configuration inputs, not full deployment approval or proof that a project is
ready. `docs/ops/PRODUCTION_CONFIGURATION.md` is the broader inventory, including account-side items
that this session could not verify.

---

## 1. Firebase deployment authorization — **OWNER**

The Deploy workflow needs a service account key. Create a **dedicated** account; do not use your own
credentials, and do not reuse an existing key.

1. Cloud Console → IAM & Admin → Service Accounts → Create.
   - Name: `github-deploy`
   - Project: `skills-exchange-f9189`
2. Grant these four roles on the project:
   - **Firebase Rules Admin** — deploy `firestore.rules` and indexes
   - **Cloud Functions Admin** — deploy functions
   - **Service Account User** — *required*: deploying a function sets its runtime identity, which needs
     `iam.serviceAccounts.actAs`
   - **Cloud Datastore Index Admin** — deploy composite indexes
3. Keys → Add key → JSON → download **once**.
4. Store it as a GitHub **secret** named `FIREBASE_SERVICE_ACCOUNT`:
   - GitHub → the repository → Settings → Secrets and variables → Actions → **Secrets** → New
   - Paste the file's **entire contents**, including the braces.
5. **Delete the downloaded file.** The key is now only in GitHub and Google.

Verify without exposing the value:

```bash
gh secret list --repo oloyaisaac/skills-exchange    # FIREBASE_SERVICE_ACCOUNT listed, with a date
```

If you would rather not hold a long-lived key, the alternative is Workload Identity Federation. It is
strictly better practice and strictly more setup; it also requires changing `deploy.yml`'s auth step,
which I have not done because it cannot be tested from here. Say the word and I will prepare it as a
follow-up.

**Delivery to me:** nothing. Do not send me the key. I only need to know the secret exists.

---

## 2. UgaText production credentials — **OWNER**

These are read by a dozen functions, so they belong in Secret Manager, not in `.env` and never in the
APK.

```bash
firebase login
firebase use skills-exchange-f9189

firebase functions:secrets:set UGATEXT_CLIENT_ID       # prompts; paste, Enter, Ctrl-D
firebase functions:secrets:set UGATEXT_CLIENT_SECRET
```

Each command **prompts**. Do not pass the value as an argument — an argument is in your shell history
and in the process list for the life of the command.

Verify (names and versions only, never contents):

```bash
gcloud secrets versions list UGATEXT_CLIENT_ID --project skills-exchange-f9189
```

**Delivery to me:** nothing. The preflight job reports `present`, and a send either works or returns a
typed error I can act on.

---

## 3. UgaText production sender ID — **OWNER**

The sender ID must be **approved by UgaText for this account**. It is 3–11 alphanumeric characters. It is
*not* secret — it appears in every SMS a worker receives — so it goes in a repository variable, where it
is reviewable.

1. Get the approved value from the UgaText dashboard. **If it is not approved yet, stop here**; do not
   substitute a plausible string. The provider returns `403 SENDER_ID_NOT_APPROVED` and the preflight
   will call anything malformed an error.
2. Store it as a repository **variable** (not a secret):
   - GitHub → Settings → Secrets and variables → Actions → **Variables** → New repository variable
   - Name: `UGATEXT_SENDER_ID`, Value: the approved ID
3. Optionally also set `SMS_PROVIDER_EXPECTED=ugatext` (the deploy step defaults to it). With it set, a
   deployment that cannot send records a durable `sms_admin_alerts` fault instead of a log line.

Verify:

```bash
gh variable list --repo oloyaisaac/skills-exchange    # shows the value; it is public
```

The deploy workflow writes this into `functions/.env` before `firebase deploy` and **fails the deploy
step** if it is absent, because a parameter with no value produces a provider that cannot be
constructed — which is the S-1 defect this whole round exists to close.

---

## 4. Outstanding account activation — **OWNER**, in this order

| # | Action | Blocks | Verify |
|---|---|---|---|
| a | Fund the UgaText wallet | Every send (`402 INSUFFICIENT_BALANCE`) | `GET /sms/balance` → `account_status` usable |
| b | Confirm OTP permission on the account | Sign-in cutover only | dashboard; then `UGATEXT_OTP_ENABLED=true` |
| c | Create or confirm a Verify Service | OTP | `GET /verify/services`; note the `vsvc_…` id → `UGATEXT_OTP_SERVICE_ID` |
| d | Register the **webhook** URL | Delivery receipts (Test D) | dashboard shows the endpoint; capture `whsec_…` → `UGATEXT_WEBHOOK_SECRET` |
| e | Register the **inbound** URL | **STOP handling.** Without it an opt-out is silently ignored | dashboard |
| f | Provision `OPPORTUNITY_REF_SECRET` | Deep-link key separation (works without, sharing a key) | `gh secret list` |

The two URLs are, after the first successful deploy:

```
https://us-central1-skills-exchange-f9189.cloudfunctions.net/ugatextWebhook
https://us-central1-skills-exchange-f9189.cloudfunctions.net/ugatextInbound
```

Confirm the region from the deployed function rather than trusting this line; gen-1 defaults to
`us-central1` and nothing in this repository overrides it.

---

## 5. Authorising the deploy

The workflow is **manual-dispatch only**. A push or merge to `main` cannot deploy. The dispatch must
be launched from the trusted workflow on `main` and name a commit reachable from `main`; its target
defaults to `staging`. Production requires both selecting
`production` and explicitly checking `confirm_production`.

For a staging deployment (only after the staging project and credentials are provisioned):

```bash
TARGET_SHA="$(git rev-parse main)"
gh workflow run deploy.yml --ref main -f ref="$TARGET_SHA" -f environment=staging -f confirm_production=false
gh run list --workflow=deploy.yml --limit 1    # identify the run just created
```

For production, do not use the command until the owner has separately authorized the exact commit and
target. `confirm_production=true` is required in addition to selecting the `production` environment.

What the workflow will do, in order:

1. **verify** — catalogue freshness, Firestore rules emulator tests, Storage rules structural check,
   Functions build and unit tests. Nothing ships if a verification step fails.
2. **preflight** — inspect required inputs, print presence/shape only, and never reveal values.
3. **deploy** — refuse a ref not on main; require production confirmation when selected; check the
   credential; install firebase-tools; **write `functions/.env`**; deploy
   `firestore:rules,firestore:indexes,storage` **first**, then `functions`; delete `.env` in a `finally`
   step; publish diagnostics on failure.

Rules and indexes go first deliberately: if the function deploy then fails, the security boundary is
already the hardened one rather than the stale one.

**The Firebase deploy step is gated on the service account, not on `preflight.ready`.** The sender ID
has its own fail-closed check: if it is absent or malformed, parameter preparation fails before any
Firebase command. A partial UgaText API credential pair fails preflight; if both API credentials are
absent, the workflow still attempts Firebase commands rules-first, but Firebase may reject the functions
deploy if required secret values are not provisioned. Treat that as a real deploy failure; do not infer
that functions deployed from the job's start or from a green preflight. The `ready` output is
informational; do not use it as owner approval or as proof of a live deployment.

**Missing-input outcomes are distinct:** if the service-account secret is unavailable to preflight, the
job name and summary say `NOT DEPLOYED`. If it is present but unavailable to the deploy job, the
credential step reports that no Firebase commands ran. A missing/malformed sender ID fails parameter
preparation before Firebase, and a partial API-credential pair fails preflight. If both optional
UgaText API credentials are absent (not partial), a valid sender ID and both Firebase credential gates
still let the workflow attempt the rules-first deployment; Firebase may reject functions if required
secret values are not provisioned. With both API credentials present, the same verification, target and
credential gates still apply. A green skipped/manual run is never evidence that rules or functions are live.

---

## 6. After the deploy — verification, not assumption

| # | Check | Command / evidence | Pass means |
|---|---|---|---|
| 1 | Functions exist | `gcloud functions list --project skills-exchange-f9189` | `sendOtp`, `verifyOtp`, `ugatextWebhook`, `ugatextInbound`, `sweepDispatchWindows` present |
| 2 | Rules are live | Firestore console → Rules → the deployed timestamp matches the run | The hardened rules, not a previous version |
| 3 | Indexes built | Firestore → Indexes, all `Enabled` | Dispatch queries will not fail at runtime |
| 4 | Provider authenticates | `GET /sms/balance` with the production pair | `account_status` usable — **this is the first real evidence of anything** |
| 5 | No config alert | `sms_admin_alerts` empty | The code agrees it is configured |
| 6 | Sender ID reached the function | One test send (Test A) | Message arrives from the approved sender |

Steps 1–5 are **free and reversible**. Step 6 is Test A: one SMS, UGX 25, and it needs your approval of
the number and the exact text.

---

## 7. Rollback

| Failure | Rollback |
|---|---|
| Deploy step fails on rules | Nothing was applied; fix and re-run. Rules deploy is atomic per file |
| Deploy step fails on functions | Rules are already live (deployed first, by design). Re-run functions only: `firebase deploy --only functions` |
| Bad function behaviour after deploy | `firebase rollback` is not a gen-1 feature; redeploy the previous commit, which the workflow accepts because it is on `main` |
| UgaText misbehaving | Set `LEGACY_SMS_FALLBACK_ENABLED=true` (it is the default) and `SMS_PROVIDER_EXPECTED=africastalking`; AT carries the traffic, costed and traced since MSG-029 |
| OTP broken after cutover | Unset `UGATEXT_OTP_ENABLED`; `selectOtpProvider` returns `null` and sign-in reverts to Africa's Talking with no deploy |

That last row is the reason the OTP flag is an explicit `"true"` rather than "not false": the rollback is
a variable change, not a code change.

---

## 8. What I need from you, and what I do not

**I need:** confirmation that each of §1–§4a is done, the approved sender ID (public — safe to state), the
destination number and exact message text for Test A, and your explicit authorisation to deploy.

**I do not need, and will not ask for:** the service-account JSON, the client secret, the webhook secret,
or any value that Secret Manager holds. If you paste one into this chat, treat it as compromised and
rotate it.
