# Where the UgaText credentials go

**Short answer: they go into Google Secret Manager, not into this repository.** There is no file in this
repo — and no file that should ever be created in it — that holds the real `UGATEXT_CLIENT_SECRET`. That
is not an omission; it is the point of the `defineSecret` mechanism.

**Important warning, read before you start.** This repository has `.env` / `.env.example` in a *second*
role: the Secrets Gradle Plugin compiles most properties from them into the **Android APK**. A server
credential placed there would be published inside the app, readable by anyone who downloads it. The
UgaText credentials are server-side only and must never appear in `.env`, `.env.example`, `local.properties`,
`build.gradle`, or any `app/src/main/` file. `.env.example` says so at the top in its own words.

---

## 1. The three places, and which is which

| Place | Holds | Can a real secret live here? |
| --- | --- | --- |
| **Google Secret Manager** | `UGATEXT_CLIENT_ID`, `UGATEXT_CLIENT_SECRET`, `UGATEXT_WEBHOOK_SECRET` | **Yes — this is the only place.** |
| `functions/.env` (gitignored) | Optional: the same names, for `firebase emulators:start` only | Yes, but local sandbox only. Never committed. Never deployed. |
| Repository files (`functions/src/`, docs) | **Names only**, via `defineSecret("...")` | **No.** Names, not values. |

## 2. The repository already tells you where they go

`functions/src/index.ts` lines 41–43 are the declaration:

```ts
const ugatextClientId = defineSecret("UGATEXT_CLIENT_ID");
const ugatextClientSecret = defineSecret("UGATEXT_CLIENT_SECRET");
const ugatextWebhookSecret = defineSecret("UGATEXT_WEBHOOK_SECRET");
```

`defineSecret(name)` is a **reference**. It tells Cloud Functions "this function needs a secret called
`UGATEXT_CLIENT_ID`, and the value will be provided at runtime". The value is stored in Secret Manager
and injected only while the function is running. There is deliberately no file to edit.

The consuming side is `functions/src/messaging/ugatextProvider.ts`:

```ts
const clientId     = (env.UGATEXT_CLIENT_ID ?? "").trim();
const clientSecret = (env.UGATEXT_CLIENT_SECRET ?? "").trim();
if (clientId.length < 8 || clientSecret.length < 16) return null;   // not configured -> degrade, don't crash
```

and those two are sent as HTTP headers on `POST /sms/send` (`ugatextProvider.ts:302–303`):

```
Client-ID:     <UGATEXT_CLIENT_ID>
Client-Secret: <UGATEXT_CLIENT_SECRET>
```

The `env.` object above is populated from Secret Manager at runtime. For local emulation it is populated
from `functions/.env` instead — same names, different source. That is the only reason `functions/.env`
exists at all.

## 3. Setting the real values (the step you were looking for)

Run these on a machine with the Firebase CLI installed and logged in to the project
(`skills-exchange-f9189`). **Each command prompts for the value.** Do not pass it as an argument — an
argument lands in shell history and in the process list.

```bash
firebase login
firebase use skills-exchange-f9189

firebase functions:secrets:set UGATEXT_CLIENT_ID
#   -> paste the client id when prompted, press Enter, then Ctrl-D

firebase functions:secrets:set UGATEXT_CLIENT_SECRET
#   -> paste the client secret when prompted

firebase functions:secrets:set UGATEXT_WEBHOOK_SECRET
#   -> generate one rather than reusing anything:  openssl rand -hex 32
```

**Correction on `OPPORTUNITY_REF_SECRET`.** An earlier version of this document told you to run
`firebase functions:secrets:set OPPORTUNITY_REF_SECRET`. **That does nothing.** The code reads that name
from `process.env` and it is *not* declared with `defineSecret`, so setting it through the secrets
command creates a Secret Manager entry that no function ever mounts.

In practice the deep-link signer falls back to `UGATEXT_WEBHOOK_SECRET` —
`process.env.OPPORTUNITY_REF_SECRET || secretOrEnv(ugatextWebhookSecret, "UGATEXT_WEBHOOK_SECRET")` — so
**you do not need to set it at all.** The links are signed with the webhook secret. Both the issuing path
(`sweepDispatchWindows`, which sends the SMS) and the verifying path (`resolveOpportunityLink`) now mount
`ugatextWebhookSecret`, so they agree.

## Which functions mount which secret

`check_secret_mounting.mjs` enforces this list; it fails the build when a trigger reaches a
secret-reading helper without mounting the bundle that helper needs. It used to accept *any* secret,
which is how two functions below went three commits mounting the wrong one (MSG-020).

| Function | Mounts | Why |
| --- | --- | --- |
| `sweepDispatchWindows` | UgaText + webhook secret | sends the SMS fallback and issues the deep link (MSG-017) |
| `resolveOpportunityLink` | UgaText + webhook secret | verifies the link it is resolving (MSG-017) |
| `sendPendingSms` | UgaText | sends the queued fallback |
| `monitorSmsWallet`, `sweepSmsStatus` | UgaText | balance read and status polling |
| `ugatextWebhook`, `ugatextInbound` | webhook secret only | verify signatures; send nothing |
| **`onJobCreated`** | UgaText **and** Africa's Talking | district alerts go through `sendSmsAlert`, which prefers UgaText (MSG-020) |
| **`onSosIncidentCreated`** | UgaText **and** Africa's Talking | the SOS alert goes through the same helper (MSG-020) |
| `sendOtp`, `verifyOtp` | both OTP bundles | UgaText Verify, with the legacy path retained |

The last two were the defect: they mounted **only** Africa's Talking while calling a helper that tries
UgaText first. On a UgaText-only deployment the district alert went out over the provider this
migration exists to retire, and the SOS alert — which is safety-critical and has no second channel —
failed outright.

Only set `OPPORTUNITY_REF_SECRET` as a separate secret if you deliberately want link-signing separated
from webhook verification — and if you do, it must first be added to the function definitions as a
`defineSecret`, otherwise it stays invisible to them.

**To replace a value later** (this is your revoke-and-reissue path), run the *same* command again. It
overwrites. There is nothing to find and edit — the location is the secret name, not a file:

```bash
firebase functions:secrets:set UGATEXT_CLIENT_SECRET
```

Then redeploy so the running functions pick up the new version:

```bash
firebase deploy --only functions
```

## 4. Confirming presence without ever printing the value

```bash
# Lists the secrets that exist. Shows names and versions, never values.
firebase functions:secrets:access UGATEXT_CLIENT_ID | wc -c    # non-zero = set
```

Or in the console: **Google Cloud Console → Security → Secret Manager → project
`skills-exchange-f9189`**. You will see four secrets by name. That page is the "where do they live"
answer — bookmark it.

## 5. The end-to-end order that matters

Setting the secret is not enough on its own. In this order:

1. `firebase functions:secrets:set …` for all three (above).
2. Put the **same** `UGATEXT_WEBHOOK_SECRET` into the UgaText dashboard when you register the webhook
   URL. If these disagree, every real callback is rejected with **401** and delivery looks broken for a
   reason unrelated to the code.
3. `firebase deploy --only firestore:rules,firestore:indexes` — `sms_admin_alerts` needs its composite
   index or the admin overview returns no alerts (it degrades quietly rather than throwing).
4. `firebase deploy --only functions`.
5. **Read-only check before spending anything:** call `getSmsMessagingOverview` as an admin. Expect
   `configured: true` and a real wallet balance. This proves the credentials work and costs nothing.
   If this fails, stop — step 6 will not work either.
6. The one approved live send, per `docs/qa/PRODUCTION_SMS_TEST_PLAN.md`.
7. Confirm delivery **on the handset**, not from the API response. `queued` is not delivered.

## 6. What "configured" actually depends on

`loadUgaTextConfig` returns `null` — meaning "not configured, degrade gracefully" — unless **both** values
are present and long enough (`clientId.length >= 8`, `clientSecret.length >= 16`). So if the admin overview
reports `configured: false`, the cause is one of:

- the secret was never set;
- it was set in the wrong project (`firebase use` points elsewhere);
- the function was not redeployed after setting it;
- the value is too short to be a real credential (whitespace, a truncated paste).

## 7. If you need these values locally (emulator only)

Create `functions/.env` — **gitignored**, verified — and put the names there:

```bash
# functions/.env   -- NEVER COMMIT. Verified ignored by .gitignore:37.
UGATEXT_CLIENT_ID=...
UGATEXT_CLIENT_SECRET=...
UGATEXT_WEBHOOK_SECRET=...
```

Check that it is ignored before you type a real value into it:

```bash
git check-ignore -v functions/.env     # must print a .gitignore match
```

If that command prints nothing, **stop** — the file is not ignored and must not receive a secret.

## 8. Handling a leaked credential

Because a credential in chat, a log, a screenshot or a ticket is exposed regardless of whether it was
used, the procedure is:

1. **Revoke in the UgaText dashboard** — this is the step that actually ends the exposure. Everything
   else is cleanup.
2. Issue a new client id / secret.
3. `firebase functions:secrets:set UGATEXT_CLIENT_ID` and `… UGATEXT_CLIENT_SECRET` again, entering the
   new values.
4. `firebase deploy --only functions`.
5. Update the UgaText dashboard's stored copy if it keeps one.

There is no repository change in any of those steps, which is exactly why a leaked key cannot leak
through this repo.

---

**Related:** `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` (the one approved live send),
`docs/architecture/UGATEXT_MESSAGING_ARCHITECTURE.md` (the provider seam),
`docs/ops/DEPLOY_AND_ROLLBACK.md` (deployment).
