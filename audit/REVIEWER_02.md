# REVIEWER 2 — Authentication

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** repository root, `main` at `7b618cf`, working tree clean (verified before starting)
**Scope:** Google Sign-In, phone authentication, Firebase Authentication, session management, token
handling, logout, account creation and recovery, Android/web OAuth client configuration.

---

## 1. Files examined

| Path | Lines | Why |
|---|---|---|
| `app/src/main/java/com/example/data/remote/FirebaseService.kt` | 1,855 | auth gateway: state listener, Google, phone, link, sign-out, App Check |
| `app/src/main/java/com/example/util/GoogleSignInHelper.kt` | 59 | Google client construction and fail-closed config guard |
| `app/src/main/java/com/example/data/remote/IdentityLinkResult.kt` | — | link outcome model + pure message rules |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | 3,428 | session restore, logout, identity resolution |
| `app/src/main/java/com/example/data/local/SessionManager.kt` | — | persisted session keys, expiry, device binding |
| `app/src/main/java/com/example/ui/components/AuthModal.kt` | — | auth UI: Google result handling, phone entry |
| `app/src/main/java/com/example/MainActivity.kt` | 83 | phone-auth Activity attachment |
| `firestore.rules` | 401 | authorization enforcement (`request.auth.uid`, custom claim) |
| `functions/src/runtime.ts`, `functions/src/appCheck.ts` | 45 / 24 | central callable runtime + App Check wrapper |
| `app/src/test/java/com/example/ui/viewmodel/{RestoreSessionIdentity,PhoneAuthIdentity,WorkerAuthorization}SecurityTest.kt` | — | 27 focused auth tests |
| `rules-test/firestore.rules.test.mjs` | — | 31 emulator rule tests |
| `google-services.json` (root) and `app/google-services.json` | — | Firebase project binding (see F-2.7) |

---

## 2. What is actually implemented

### 2.1 Google Sign-In — real, with a fail-closed config guard

`GoogleSignInHelper` builds a genuine `GoogleSignInOptions` client with `requestIdToken(WEB_CLIENT_ID)`
and `requestEmail()` (`GoogleSignInHelper.kt:42-50`). The web client id is **not** hard-coded: it comes
from `BuildConfig.GOOGLE_WEB_CLIENT_ID`, resolved by `app/build.gradle.kts:289-295` from an environment
variable, a Gradle property, or an untracked `.env`, in that order.

`isConfigured` rejects an empty id and rejects the `000000000000-` placeholder, and `getClient` returns
`null` when not configured, so the UI disables the button and shows `NOT_CONFIGURED_MESSAGE` rather than
sending a request with an empty `requestIdToken`. **This is correct fail-closed behaviour.**

The token is exchanged for a Firebase session at `FirebaseService.signInWithGoogle` (`:743-746`) via
`GoogleAuthProvider.getCredential(idToken, null)` + `signInWithCredential`.

**Status: Implemented but not verified** — the exchange cannot be exercised without a configured
`GOOGLE_WEB_CLIENT_ID` and a real Google account in this environment.

### 2.2 Phone authentication — real Firebase Phone Auth, and it fails closed

This is not a placeholder. `sendPhoneVerificationCode` (`:775-826`) normalises input to E.164
(`toE164PhoneNumber`, `:96-...`), requires an attached Activity (Play Integrity / reCAPTCHA fallback,
`:779-781`), and calls the real `PhoneAuthProvider.verifyPhoneNumber` with
`PHONE_VERIFICATION_TIMEOUT_SECONDS = 60`.

The verification id is held **privately on the service instance** (`pendingPhoneVerificationId`, `:177`)
and the code can only be exchanged by that instance.

`verifyPhoneCode` (`:841-880`) applies a gate before touching Firebase
(`phoneVerificationGateFailureReason`), then after `signInWithCredential` it rejects the result unless
**all** of these hold:

- a user exists,
- the user is **not** anonymous,
- `user.phoneNumber` is not blank,
- the verified digits **match the phone number the user asked to verify**
  (`phoneDigitsOf(user.phoneNumber) != phoneDigitsOf(requestedPhoneNumber)` → failure).

`signInAnonymously()` exists but is explicitly documented and implemented as **not** an authentication
method (`:288-315`), and never mints an identity when a real user is already signed in.

**Status: Implemented but not verified** (needs a real SMS and Play Integrity). **The logic is
independently strong**: the verified-number match check is the control that stops a credential issued
for number A being used to claim identity B, and it is present.

### 2.3 Session restore — Firebase is the authority, cached identity is never trusted alone

`restoreSession` (`ViewModel:344-400+`) applies four independent controls in order:

1. **Expiry**: a cached session older than 7 days is cleared (`sessionAge > 7*24*60*60*1000L`).
2. **Device binding**: if a saved device id exists and differs from the current one, the session is
   cleared.
3. **Firebase authority**: `decideRestoreIdentity(cachedUid, firebaseUid)` (`:3376-3386`) returns
   `None` when Firebase has no uid, treating a missing/blank/`DEMO_PROFILE_ID` uid as no identity.
4. **Profile eligibility**: `resolveRestoredProfile` adopts a row **only** if `row.id ==
   authenticatedUid`; a newer row, a row sharing a phone number, or the seeded placeholder all yield
   `null`.

**Status: Implemented and verified by inspection, with dedicated tests** — 5 tests in
`RestoreSessionIdentitySecurityTest`.

### 2.4 Authorization at the data layer — enforced in rules, not just the client

`firestore.rules` is authorization-bearing rather than decorative:

- `isDocOwner(uid)` = `request.auth.uid == uid`; `isAdmin()` = **custom claim** `request.auth.token.admin == true`.
- `jobs/{jobId}`: read restricted to owner / assigned provider / admin; `create` requires
  `request.resource.data.postedByUid == request.auth.uid`; ownership is immutable on update.
- `hasFreshAuth()` requires `auth_time` within 5 minutes for destructive owner actions.
- Numerous money collections are `allow write: if false` (client-immutable; server-only via Admin SDK).
- **No catch-all `match /{document=**}`** is present, so any path not explicitly matched is denied by
  Cloud default.
- `isAdmin` can only be granted by `scripts/grant-admin.js` (out-of-band `setCustomUserClaims`); **no
  application code path grants it.** Verified by repo-wide grep.

### 2.5 App Check — enforced on every callable

All 46 `.https.onCall` handlers obtain their runtime from `callable()` / `providerCallable()`
(`functions/src/runtime.ts:35-41`), both of which spread `withAppCheck(...)` →
`{ enforceAppCheck: true }` (`functions/src/appCheck.ts:20-24`). One callable
(`searchLocalPlaces`, `index.ts:4223`) calls `withAppCheck` directly. **Verified: no callable bypasses
App Check.** Client side installs Play Integrity in release and the debug provider in `DEBUG`
(`FirebaseService.kt:225-236`).

### 2.6 Logout — completes the full revocation sequence

`logoutUser` (`ViewModel:3078-3100+`) mirrors the identity record, then revokes refresh tokens
(`revokeMyTokens` → callable, `FirebaseService.kt:336-347`), deletes the **device** push token
(`deleteDevicePushToken`, so the phone stops receiving another person's notifications),
clears all user data, calls `firebaseService.signOut()` (which also clears any pending phone
verification), and clears the persisted session.

### 2.7 Identity linking — collisions are reported, not silently absorbed

`linkGoogleAccount` (`:726-738`) uses `user.linkWithCredential(...)` and maps
`FirebaseAuthUserCollisionException` to `IdentityLinkResult.Collision`. The pure
`IdentityLinkRules.linkMessage` gives the user an actionable explanation instead of a raw error, and
a collision is never reported as success.

### 2.8 The demo profile is rejected everywhere, never accepted

`DEMO_PROFILE_ID` (`user_default_me`) is a legacy seeded row. Every auth decision that reads it
**excludes** it (`ViewModel:483-486, 1386-1388, 1469-1473, 1951, 1988, 2297, 3250, 3351`). No code path
accepts it as an identity. `AppDatabase` never seeds it on a fresh install.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-2.1** | **Session trust is ultimately local.** `SessionManager.getIsAuthenticated()` gates UI state and a 7-day expiry is enforced from a **device-clock** timestamp. Firebase is consulted only to confirm a uid exists. A rooted/compromised device with a forged DataStore could present `isAuthenticated = true`, and every local-only gate (worker mode, profile) would pass; server data would still be protected by rules, so this is a **local UI-trust** issue, not a data breach. | Medium | No |
| **F-2.2** | **`hasFreshAuth()` deletes are unenforceable on legacy tokens.** A token without `auth_time` fails `is int`, so the rule denies — fail-closed and correct, but it also means any client whose token lacks `auth_time` silently cannot perform delete operations. Not a vulnerability; a usability cliff. | Low | No |
| **F-2.3** | **Account recovery is absent.** There is no password (phone/Google only), so no reset flow is needed, but there is also **no account-recovery path** when a user loses the phone number *and* the Google account — the only route is contacting support, which has no in-app implementation. | Medium | No |
| **F-2.4** | **Google sign-in is disabled in any build without `GOOGLE_WEB_CLIENT_ID`.** Correct fail-closed behaviour, but it means phone-only signup is the *only* path in an unconfigured build — verified by reading the guard, and it should be a documented build requirement (see R29). | Low | No (build config) |
| **F-2.5** | **No ID-token refresh or revocation check on the client.** `grep` finds no `getIdToken` usage; callables rely on the SDK's automatic attachment. That is correct for Functions, but the client never proactively refreshes or detects a revoked token, so a revoked session continues until the next call fails. | Low | No |
| **F-2.6** | **Phone-auth dependency on a live Activity is a real availability constraint.** `attachPhoneAuthActivity` uses a `WeakReference`; if the Activity is destroyed mid-verification (rotation, process trim), `sendPhoneVerificationCode` fails with "unavailable right now". Fail-closed and safe, but rotation during OTP entry is a plausible user-visible failure. | Medium | No |
| **F-2.7** | **A duplicate, syntactically invalid `google-services.json` exists at the repository root.** It is tracked, it is **not** in `.gitignore`, it did not exist at `3a40682`, it is **absent from both of my PR commits**, and it was present in `main` at the time of this audit. Its `mobilesdk_app_id` is `1:420248329042:android:a1b2c3d4e5f6g7h8i9j0k` — containing `g,h,i,j,k`, which are **not hexadecimal digits and therefore cannot be a real Firebase app id** — and it carries **no `api_key`**. It is a different file from the real `app/google-services.json` (`…7fa8317859e131243e388b`). It is currently **failing CI on `main`**: `check_repo_hygiene.mjs` rejects it as "a root file that is neither a document nor a build/config file", which breaks the Documentation-checks and Supply-chain jobs (run `45458029642`). | **High** | **Yes** — it breaks the pipeline on `main` |

---

## 4. Tests performed

### Executed locally in this environment

```
$ cd functions && npm ci            -> completed
$ cd functions && npm run build     -> tsc, exit 0
$ cd functions && npm test          -> 349 tests, 349 pass, 0 fail

$ cd rules-test && npm ci           -> exit 0
$ cd rules-test && npm test         -> 31 tests, 0 pass, 31 fail
      ...all 31 fail with:
      "The host and port of the firestore emulator must be specified."
```

**Interpretation of the rules-test result — stated precisely rather than spun:** those 31 failures are
**not rule failures**. They are the harness refusing to start because no Firestore emulator is running,
and the emulator requires Java, which is absent here. The same suite runs under `firebase emulators:exec`
in CI, where job "Firestore rules tests (emulator)" is green on `7b618cf`. **A locally-red emulator suite
is therefore not evidence that the rules are broken**, and I am not treating it as either. It does mean I
have **not** independently executed the rules.

### Not executed, and why

- Android compilation / JVM unit tests (including the 27 auth security tests): **no JDK, no Android SDK**.
  The 582-test JVM suite is green on `main` (Android run `45458029845`, `7b618cf`).
- Any live sign-in: **no Firebase credentials, no Google account, no SMS-capable device.**
- Rules execution: **no emulator** (above).

### Static checks run

```
grep -c "https.onCall" functions/src/index.ts        -> 46
grep -n "onCall" | grep -v "callable\|providerCallable\|withAppCheck"  -> 0 bypassing
repo-wide grep "setCustomUserClaims"                 -> only scripts/grant-admin.js
repo-wide grep "getIdToken"                          -> 0
```

---

## 5. Cross-references (owned elsewhere)

| Belongs to | Observation |
|---|---|
| R20 | `isAdmin()` exists in rules and is used, but no admin UI was assessed here; whether an operator can actually be granted the claim and use it is R20's scope. |
| R22 | App Check is enforced on callables but **not** on direct Firestore/Storage access from the rules; whether `request.app` is checked in `firestore.rules`/`storage.rules` is R22's scope. |
| R23 | F-2.1 (local session trust) is a security finding that should be consolidated with the broader threat model in R23. |
| R29 | F-2.7 (root `google-services.json`) is also a release-blocking build/repo issue; R29 should confirm removal and add it to `.gitignore`. |
| R16 | Push-token deletion on logout implies token registration exists; FCM delivery is R16's scope. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 2 — Authentication |
| Feature | Google Sign-In — **Implemented but not verified** (real `GoogleSignInOptions` + `requestIdToken`; needs configured client id and a Google account) |
| Feature | Phone auth — **Implemented but not verified** (real `PhoneAuthProvider`; fails closed; verified-number match enforced) |
| Feature | Session restore — **Implemented and verified by inspection + 5 tests** (7-day expiry, device binding, Firebase authority, uid-match profile adoption) |
| Feature | Data-layer authorization — **Implemented**; rules are owner/claim scoped with no catch-all allow. **Not executed locally** (no emulator) |
| Feature | Logout — **Implemented and verified by inspection** (revoke tokens, delete device push token, clear data, clear session) |
| Feature | App Check — **Implemented and verified by inspection** (all 46 callables wrapped) |
| Files | see §1 |
| Verified how | source inspection, grep-based call-graph checks, executed backend suite (349/349), executed rules harness (31 fail = no emulator), CI evidence on `main` |
| Not verified | live sign-in of any kind; rules execution; any Android runtime behaviour |
| Blocks production | **Yes — F-2.7 only**, and it is a pipeline/repo blocker, not an auth-logic defect. Authentication logic itself is the strongest area audited so far. |

---

## 7. Report completeness check

- [x] Review number and title stated
- [x] Relevant source files identified with line numbers
- [x] Actual implementation examined (not documentation)
- [x] Execution paths traced: UI → ViewModel → FirebaseService → Firebase Auth; and rules → `request.auth`
- [x] Verified functionality separated from unverified (§2, statuses per feature)
- [x] Incomplete/defective functionality identified (§3)
- [x] Missing functionality identified (account recovery, F-2.3)
- [x] Tests recorded with actual results and honest interpretation (§4)
- [x] Local limits stated
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 2 complete. Reviewer 3 (User Profiles and Account Management) is next and has
not begun.
