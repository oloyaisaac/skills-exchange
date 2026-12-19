# Africa's Talking credential — rotation still required

**Status: OPEN. Owner action required. This document deliberately contains no credential value.**

## What happened

A real Africa's Talking API key was committed to the Android client
(`app/src/main/java/com/example/data/remote/AfricaTalkingService.kt`) and used there for HTTP Basic
authentication. It was removed from the current source when OTP verification moved to Cloud
Functions (REM-011/REM-022) — `AfricaTalkingService` now calls `sendOtp`/`verifyOtp` and holds no
key at all.

## Why removal is not remediation

The key remains retrievable from git history by anyone who clones the repository. Deleting a value
from the current file changes what the code does today; it does not change who has seen it. The
credential must be treated as **compromised** until it is revoked at the provider.

## Why it matters even though it left the APK

While it was in the client, the key shipped inside every built APK and could be extracted from a
decompiled app. Anyone holding it could send SMS to arbitrary numbers billed to this project's
Africa's Talking account — a direct financial and abuse exposure, and an OTP-flooding vector
against users.

## The exact action required

1. Sign in to the Africa's Talking dashboard for the `skills-exchange` account.
2. **Revoke** the API key that was committed (do not merely create a new one alongside it — the old
   key keeps working until revoked).
3. Issue a new key and store it **only** in the Cloud Functions secret environment
   (`AFRICA_TALKING_API_KEY`), never in the repository, never in the APK.
4. Confirm the Functions deployment reads the new secret; the SMS path fails closed when it is
   absent (`sms.ts` refuses a key shorter than 16 characters rather than sending unauthenticated).
5. Record the rotation date in this file.

**This repository's agent has NOT performed any of these steps.** They require access to a real
provider account and are an irreversible change to a production credential. They are owner actions.

## What the repository now enforces so this cannot recur

| Guard | What it prevents |
| --- | --- |
| `scripts/secret_scan.mjs` | Full credentials **and partial fragments**. The fragment rule exists because a review report quoted `atsk_` plus four characters and was invisible to the old minimum-length pattern. |
| `scripts/check_secret_scan_is_narrow.mjs` | The scan's own exemptions. It runs the scanner against synthetic probes: a full key, a partial key, and a key injected into `google-services.json` must all be reported, while the legitimate Firebase **client** key (a public identifier compiled into every APK) must not be. |

The exemption for `google-services.json` is scoped to the **value**, read from the tracked config,
not to the file. A file-level exemption excuses everything anybody types into that file later, which
was demonstrated by appending a valid key to it and watching the scan pass.

## What is NOT exposed

`app/google-services.json` contains the Firebase **client** API key. That is a client identifier
present in every APK by design; it is not a server credential, and its protection is app-restriction
and API-restriction in the Google Cloud console rather than secrecy. It is listed here so that a
future reader does not "fix" it by deleting a file the build requires.
