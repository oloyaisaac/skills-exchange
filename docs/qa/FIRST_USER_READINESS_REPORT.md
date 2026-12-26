# FIRST USER READINESS REPORT

**Date:** 2026-11-24 · **Branch:** `arena/15535ed2-skills-exchange` · **HEAD:** `6a5e3ff`
**Scope:** readiness of Skills Exchange for its first real client + worker test on two physical
devices. **Method:** source inspection only. **No device, no production write, no credential.**

Statuses: READY · READY WITH LIMITATIONS · NOT READY · NOT TESTED.

---

## 1. Overall readiness assessment

# NOT READY

The intended journey breaks at step 4 of 8. The worker cannot discover the client's job, because:

- the app has **no Firestore job-collection query** (only single-document reads);
- the worker's job list is a **device-local Room query** that only ever holds jobs that device made;
- `firestore.rules` **denies a worker any read** of a job they are not assigned to;
- quotes are written **only to Room**, so a client never receives a worker's response.

There is a **second, independent blocker on the client side**: the app publishes a job with
`status = "REQUESTED"` and never sets `dispatchEnabled`, while the backend dispatcher queries for
`status == "POSTED"` **and** `dispatchEnabled == true`. That query can never match a job the app
creates, so automatic dispatch never runs either.

Neither is a compatibility defect between two versions. **Both fail between two copies of the current
build.** See `FIRST_USER_COMPATIBILITY_REPORT.md` §3 and §5.1.

---

## 2. Client registration readiness — **IMPLEMENTED BUT NOT TESTED**

Registration exists (Firebase Auth; phone OTP and Google Sign-In are both present, with
`GoogleSignInHelper.isConfigured` gating the Google button on a `GOOGLE_WEB_CLIENT_ID` that is
**not committed** — it comes from env, a Gradle property, or an untracked `.env`).

Never executed on a real device by this programme. **Not verified:** that OTP delivery works for
your friend's number, that the Google button is configured on the build they hold.

---

## 3. Worker registration readiness — **IMPLEMENTED BUT NOT TESTED**

Worker onboarding exists: profile, `worker_kyc` record, `worker_training`, and a
`setWorkerActivationStatus` callable that refuses activation until KYC is `APPROVED` and training is
`COMPLETED`. That gate is well tested in the backend suite (fake Firestore) and now has 9 emulator
tests prepared — **none of which has been executed**.

**Practical blocker for the two-device test:** activating the worker account requires approving a KYC
record. You asked me not to approve real verification records, and I will not. Either the worker
account is activated by you manually through the admin path, or the test runs with an
**inactive worker** — in which case the worker may not be eligible to receive jobs at all.

---

## 4. Job creation readiness — **PARTIALLY IMPLEMENTED**

What exists and is plausible:

- A job creation form with title, category, description, budget, urgency, district, address fields,
  photos, optional lat/long.
- Client-side validation and a fail-closed ownership check: creation fails rather than writing a
  `null` `postedByUid`.
- Room insert followed by `jobs/{id}.set(..., merge)` to Firestore.
- Rules enforce `postedByUid == request.auth.uid` on create, so ownership cannot be forged.

What is uncertain or defective:

- **Status vocabulary** — the entity documents `Requested`, the feed query filters `POSTED`/`QUOTING`.
  Whether a newly created job matches the creator's own feed is **unverified** and may be broken
  (§5.1 of the compatibility report).
- **A denied sync looks like success.** On a rules rejection the job stays local, an error is logged,
  and the UI proceeds. Publish can appear to work while nothing reached Firestore.
- **Location** is optional; a job with no pinned point yields `NO_LOCATION` and never dispatches.

**Verdict: the write path probably works; "published" cannot be trusted without checking Firestore.**

---

## 5. Job discovery readiness — **NOT IMPLEMENTED**

There is no discovery. No query, no listener, no download, and the rules forbid it. This single
finding determines the overall verdict.

The existing `POSTED`/`QUOTING` filter in the local DAO suggests an intention that was never finished:
the query shape for a feed exists, but nothing feeds it.

---

## 6. Old-version / new-version compatibility — **NOT TESTED (and possibly not applicable)**

`version.properties` says `VERSION_CODE=1`, `VERSION_NAME=1.0.0`, tracked, never incremented. There
are no tags, no APKs and no release notes describing a second shipped build. **On the evidence, there
is only one version.**

What is missing: the `versionName`/`versionCode` actually installed on Device A, and whether it came
from this repository. One command settles it:

```powershell
adb shell dumpsys package com.aistudio.skillsexchange.nxptvq | Select-String versionName,versionCode
```

I make **no claim** about Device A's behaviour. The NOT READY verdict does not depend on it.

---

## 7. Notification readiness — **NOT READY**

`SkillsExchangeMessagingService` exists and handles FCM, with payload sanitising. But:

- nothing targets a worker about a newly created job (no discovery ⇒ no target list);
- the client's FCM token is collected, and the only `sendEachForMulticast` is in the backend dispatch
  path, which runs for **assignment**, not for job creation.

A worker will receive **no notification** that the friend posted a job. The in-app message *"Job
request … broadcasted to verified local specialists"* is decorative text; nothing is broadcast.

---

## 8. Security and privacy risks

| # | Risk | Severity | Note |
|---|---|---|---|
| 1 | Worker cannot read unassigned jobs | — | **Correct behaviour**, but it blocks the milestone |
| 2 | Denied job sync is not surfaced to the user | MEDIUM | Looks like success; local and server diverge silently |
| 3 | **App writes `REQUESTED`, dispatcher queries `POSTED`** | **HIGH** | `index.ts:6960`; the two words never match, so dispatch never runs |
| 3b | `dispatchEnabled` is never written by the app | **HIGH** | The dispatcher requires it `== true`; nothing sets it |
| 4 | `.firebaserc` defaults to production `skills-exchange-f9189` | MEDIUM | Any Firebase CLI command without `--project` targets production |
| 5 | Screenshot protection covers only 4 surfaces | LOW | `SecureScreen()` on 4 call sites; see §11 |
| 6 | Quotes and chat are device-local for quotes | — | Not a leak; a functional gap |

No credential was used or exposed in this report. No production record was read or written.

---

## 9. Known blockers

**BLOCKER 1 (hard):** worker job discovery does not exist → steps 4–7 of the intended workflow
cannot occur. Requires a product decision, a client query, and a **rules change** — all out of scope
here.

**BLOCKER 2:** quotes never leave the device → the client can never "receive the response".

**BLOCKER 3:** worker activation needs a KYC approval you have asked not to be made.

**BLOCKER 4:** the backend dispatcher's job query can never match an app-created job —
`status == "POSTED"` vs the app's `"REQUESTED"`, and `dispatchEnabled == true` which nothing writes.
Automatic dispatch is dead code against this client.

**BLOCKER 5:** no device is reachable from this environment (`adb` absent), so no part of this
readiness claim is device-verified.

---

## 10. Screenshot protection (Task 1 findings)

**Implementation:** one composable, `app/src/main/java/com/example/util/SecureScreen.kt`, which adds
`WindowManager.LayoutParams.FLAG_SECURE` on entry and clears it on dispose. No other mechanism
exists — no `setRecentsScreenshotEnabled`, no `isSecure`, no custom blocker.

**Protected surfaces — exactly four call sites:**

| File | Line | Surface |
|---|---|---|
| `AccountComplianceDialog.kt` | 77 | `AccountDeletionDialog` |
| `AccountComplianceDialog.kt` | 359 | `PrivacyAndTermsSheet` |
| `EscrowAndProofSheet.kt` | 130 | Escrow / proof sheet |
| `GuarantorVerificationSheet.kt` | 115 | Guarantor verification |

Anything else you saw blocked is Android's own policy (e.g. a system overlay), not this app.

**`uiautomator dump` on protected screens:** `FLAG_SECURE` blocks **capture** (screencap, screen
recording, recents thumbnail). The accessibility/node hierarchy is a different channel and
`uiautomator dump` generally still returns the view tree — it yields text and bounds, not pixels. It
is the right tool for inspecting protected screens. It cannot show images, and it exposes whatever
text is on screen, so treat the XML as sensitive.

**Debug-only screenshot mode — designed, NOT implemented.** Rationale for not shipping it now: the
four protected surfaces include the guarantor NIN flow and the doorstep PIN, and a debug flag that
disables `FLAG_SECURE` is exactly the kind of switch that reaches a release build through a copy-paste
of `build.gradle.kts`. The safe shape, if you want it later, is a **separate debug-only build type
property** read at the single point in `SecureScreen.kt`, defaulting to "protected" and requiring an
explicit opt-in — never a runtime toggle, and never keyed off `BuildConfig.DEBUG` inside the release
path. Not implemented without your approval.

---

## 11. Exact steps for the first two-device test — and where to stop

### Phase 0 — establish the facts (read-only, safe, do this first)

```powershell
# Device A (client) and Device B (worker), each over USB with debugging enabled
adb devices
adb shell dumpsys package com.aistudio.skillsexchange.nxptvq | Select-String versionName,versionCode
adb shell dumpsys package com.aistudio.skillsexchange.nxptvq | Select-String firstInstallTime,lastUpdateTime
```

Record both versions. **If they differ, tell me the numbers** — that changes the compatibility
analysis and is the one piece of evidence I could not obtain.

### Phase 1 — capture the UI (safe)

```powershell
adb shell screencap -p /sdcard/screen.png
adb pull /sdcard/screen.png docs/ui-ux-audit/<journey>/<screen>.png
adb shell uiautomator dump /sdcard/ui.xml
adb pull /sdcard/ui.xml docs/ui-ux-audit/<journey>/<screen>.xml
```

For the four protected surfaces, expect `screencap` to fail and use `uiautomator dump` only.

### Phase 2 — STOP. Approval required.

**Do not proceed past this point without my explicit approval.** The next actions write to the
production Firebase project:

- creating a job (writes `jobs/{id}` in `skills-exchange-f9189`);
- activating the worker (writes `worker_kyc` / `providers`);
- any quote, chat, or status change.

### Phase 3 — the test itself, if approved

Two **distinct** accounts. Test job title: *"Testing Skills Exchange — Need a plumber to inspect a
leaking tap."* Use no real address; a landmark only.

| Step | Device A (client) | Expect | Device B (worker) | Expect |
|---|---|---|---|---|
| 1 | Register / sign in | reaches home | Register / sign in | reaches home |
| 2 | Select client role | role persisted | Complete worker profile | profile saved |
| 3 | Create job | appears in **own** list | — | — |
| 4 | Publish | check Firestore `jobs/{id}` exists | — | — |
| 5 | — | — | Open worker home | **will be empty — this is the finding** |
| 6 | — | — | Look for the job | **not discoverable** |
| 7 | Await quote | **never arrives** | Submit quote | saved locally only |

**Expected outcome, stated in advance:** steps 1–4 pass; step 5 fails. Doing this test confirms the
analysis with real devices and produces the evidence needed to justify the backend work. It is worth
running precisely because it is expected to fail at a known step.

### Phase 4 — observability (read-only)

```powershell
npx firebase firestore:documents --project skills-exchange-f9189 ...   # read-only, requires auth
```

Prefer the Firebase console, read-only, over CLI writes. Check: `jobs` for the test id, its
`postedByUid`, its `status` value, and whether any `quotes` subcollection appears (it will not).

---

## 12. Honest statement of what this report is and is not

- It is a **source-code audit**, thorough on the discovery question, which is decidable from code.
- It is **not** device evidence. No device was connected; `adb` is not present in this environment.
- It is **not** a compatibility comparison between two shipped versions, because the repository
  evidences only one version (`VERSION_CODE=1`).
- Nothing was written to production. No credential was used.
- GAP-005 remains `VERIFICATION_PENDING`; this milestone does not change that status, and the two
  reports are separate from it.

**Verdict: NOT READY for a first real user test.** The blocking work is backend + security-rules
scope, and needs your decision before any code is written.
