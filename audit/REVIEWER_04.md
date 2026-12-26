# REVIEWER 4 — User Roles and Permissions

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `7b618cf`
**Scope:** role model, worker/client mode switching, admin authorization, privilege escalation paths, server-side role enforcement.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:114-224, 530-570, 3240-3290` | `isWorkerAuthorized`, `canAccessWorkerFeatures`, `isWorkerApprovedAndActivated`, `setUserRoleMode`, `toggleUserRoleMode` |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt:398-420` | the actual worker/client UI switch |
| `app/src/main/java/com/example/ui/screens/OnboardingScreen.kt:73, 136, 343-430` | role selection |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:1301-1400, 1600-1620` | `submitQuoteInternal`, `activateWorker` |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt:1489-1503, 878-960` | `checkAdminAccess`, job/provider sync |
| `functions/src/admin.ts` | `hasAdminClaim` |
| `functions/src/index.ts:800-880, 2195-2300` | `performEscrowRelease`, admin KYC callables |
| `functions/src/escrowRelease.ts:33-95` | `decideEscrowRelease` |
| `firestore.rules:51-56, 82-86, 100-103, 106-130, 172-186, 411-421, 423-512` | role-bearing rules |

---

## 2. What is actually implemented

### 2.1 Roles are untyped strings with one real privilege line

There is **no role enum** (grep for `enum class *Role` returns nothing). Roles are string literals —
`initialRole` is `"CLIENT"`/`"WORKER"`/`"EXISTING_CLIENT"`, the UI mode is the display strings
`"Hire a Neighbor"`/`"Offer Skills"`, and `currentActiveMode` is `"CLIENT"`/`"WORKER"`.
48 literal occurrences across the main source set. This is a maintainability finding, not a
security one, because every privileged read funnels through one predicate.

### 2.2 The worker gate is correct and fails closed

`isWorkerAuthorized(authenticated, user)` (`ViewModel:3248-3256`) requires **all five** of:

1. authenticated,
2. non-blank id that is not `DEMO_PROFILE_ID`,
3. `initialRole == "WORKER"` (case-insensitive),
4. `workerKycStatus == "APPROVED"` (exact),
5. `trainingCompleted == true`,
6. `isWorkerActivated == true`.

Any null/malformed/loading state returns `false`. `isWorkerApprovedAndActivated` (`:219-224`)
derives from it with `SharingStarted.WhileSubscribed` and a `false` initial value — fail-closed.
`canAccessWorkerFeatures()` (`:552-556`) delegates to the same predicate against `currentUserByUid`,
never the "newest Room row".

**Status: Implemented and verified by inspection.**

### 2.3 The UI switch is doubly gated

`MainScreen.kt:398-400` renders the worker dashboard **only** when
`userRoleMode == "Offer Skills"` **and** `isWorkerApprovedAndActivated`. The unlocked-by-storage
case is therefore harmless: the inner boolean is the real gate.

### 2.4 Mode toggling is gated at both entry points

`toggleUserRoleMode()` (`:558-566`) and `setUserRoleMode(mode)` (`:530-544`) each re-check
`canAccessWorkerFeatures()` before accepting `"Offer Skills"`. `setUserRoleMode` persists with
`repository.switchActiveMode(user.id, dbMode)` on the **authenticated UID's** row.

**Residual gap (F-4.4):** the five *other* writers of `userRoleMode` (`:298`, `:442`, `:507`,
`:1410`, `:1525`) assign directly from `profile.currentActiveMode` without re-checking. This is
**not exploitable today** only because `MainScreen:399` re-checks. It is one refactor away from
becoming a real defect.

### 2.5 Admin authorization is a server-verified custom claim

`hasAdminClaim(token)` (`functions/src/admin.ts:20-22`) requires `token.admin === true`.
Every admin callable calls `isAdmin(context)` before doing work (`index.ts:2111, 2195, 2259, 2581,
2714`). The client's `isAdminVerified` flag is set **only** from `checkAdminAccess()` →
`getAdminAccess` callable → `data["admin"] == true` (`FirebaseService.kt:1489-1503`), and
`verifyAdminAccess` (`VM:2438-2446`) fails closed on exception. The client boolean is
UI-convenience only; the callables are the boundary. R2 established that `scripts/grant-admin.js:54`
is the **only** writer of the claim.

**Status: Implemented and verified by inspection.**

### 2.6 Money release re-authorizes on the server

`performEscrowRelease` (`index.ts:837-875`) requires `postedByUid === callerUid`, then derives the
amount and wallet **server-side** from the job document, not from the request. A worker cannot
release their own escrow.

**Status: Implemented and verified by inspection.**

### 2.7 KYC and training are Room-only on the client

The client's entire Firestore write surface is **three collections**: `users` (2 sites),
`guarantor_submissions` (2), `guarantors` (1). The other 19 Room tables never reach Firestore.
The client **never** writes `worker_kyc` or `worker_training`; the server **never creates**
them either (`grep '\.set(|\.add('` on `worker_kyc` in `functions/src` → empty; the code at
`index.ts:2538-2540` explicitly declines to create the row).

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-4.1** | **`worker_kyc/{uid}` `create` is unconstrained, so any authenticated user can forge their own approval.** The rule is `allow create: if isDocOwner(userId)` (`firestore.rules:109`) with **no field constraint and no `kycStatus` guard** (the string `kycStatus` appears **once** in the whole file, at line 85, and only inside the `isWorkerKycApproved()` helper). A worker can therefore `setDoc(worker_kyc/<own-uid>, {kycStatus:'APPROVED'})`. The legit write path never does this: the client never writes the collection and the admin callable only ever `update()`s an **existing** document. **Mitigating facts (verified):** (a) `isWorkerKycApproved()` guards exactly **one** transition — `ACCEPTED_FUNDED → IN_PROGRESS` (`:479-481`); (b) job status is driven by the owner's Case 1 transition and by `performEscrowRelease`, which does not consult KYC; (c) the Android worker dashboard reads `workerKycStatus` from the **Room profile row**, not from this document, so the forged document does not unlock the worker UI. **Residual risk:** the document is what the admin console and `setWorkerActivationStatus` (`index.ts:2276`) read, so a forged row **misrepresents the worker as KYC-approved to operators and defeats the activation precondition**. This is a real authorization defect on the verification source of truth. | **High** | **Yes** — a user can cause an admin-owned verification record to assert `APPROVED` about themselves. |
| **F-4.2** | **`worker_training/{uid}` `update` is owner-writable with no field guard** (`firestore.rules:120`), so the training gate (`status === "COMPLETED"`, used by `setWorkerActivationStatus` at `index.ts:2289-2296`) can likewise be self-forged. Same reasoning and same mitigations as F-4.1; consolidate with it in R6. | **High** | **Yes** — same class as F-4.1. |
| **F-4.3** | **A worker can pin an approved worker onto any open job.** `jobs` `create` forces `status == 'REQUESTED'` and `esccrowStatus == 'QUOTE_PENDING'` but places **no constraint on `assignedProviderId`** (`:441-445`). The genuinely attractive branch, Case 1 (`REQUESTED → ACCEPTED_FUNDED`), **omits** `jobMoneyPinned()`'s pinned-key list (`:456-461`), which contains `assignedProviderId`/`assignedProviderUid` but which the body-level `resource.data.get('activeCollectionId','') == ''` disjunct routes around. So a non-owner — contrary to the branch's own `(OWNER ONLY)` comment — can send `status: REQUESTED, escrowStatus: QUOTE_PENDING, assignedProviderId: <themselves>`. The money check that follows (`performEscrowRelease`) would then match that worker. **Mitigating fact (verified):** the client gates the job-context `submitQuote` behind `canAccessWorkerFeatures()` (`VM:2639-2642`), and `performEscrowRelease` still requires caller == `postedByUid`, so the resident still has to release. **Residual risk:** an attacker who can write a `jobs` document can bind a qualified worker's identity to a job, and the `esccrowStatus` create value `QUOTE_PENDING` will most likely fail `esccrowTransitionAllowed()` — meaning this probably fails closed in practice, but "probably" is doing load-bearing work because the rules cannot be executed here. **Evidence limitation:** `rules-test` cannot run (no Java), so this is static reasoning about a file CI does exercise. | **Medium** | No — pending emulator confirmation in R22. |
| **F-4.4** | **`userRoleMode` has five unguarded writers.** `:298, :442, :507, :1410, :1525` assign `"Offer Skills"` directly from `profile.currentActiveMode` with no `canAccessWorkerFeatures()` re-check. A stale or tampered `currentActiveMode` in Room therefore sets *display* mode without authorization. Not exploitable today because `MainScreen:399` re-checks `isWorkerApprovedAndActivated` before rendering. | Low | No |
| **F-4.5** | **`WORKER` is self-selectable at onboarding with no verification** (`OnboardingScreen.kt:73, 136, 427` → `loginWithGoogle(initialRole = selectedRole)`). This is **by design and safe**: `initialRole` is an *intent*, and no privilege follows from it — quotes, dashboard and mode switching all require the KYC/training/activation gate. Recorded so R5/R6 do not re-flag it as an escalation. | Informational | No |
| **F-4.6** | **`providers/{uid}` lets the owner write every field, including `isActivated`, `kycStatus` and `walletBalanceDisplay`** (`firestore.rules:415-417`). Mitigated: the client payload (`FirebaseService.kt:929-941`) is an explicit 11-field map that excludes all three, and `syncProviderToFirestore` is called only from `VM:2103`. A direct client write could still set them, but nothing in the app reads the Firestore copy for authorization. **Cross-ref R7.** | Low | No |
| **F-4.7** | **`SubmitQuoteInternal` has no worker-authorization check.** `repository.submitQuoteInternal` (`:1312-1400`) validates rate, hours, job state, self-quote and duplicates — but never calls `isWorkerAuthorized`. The gate exists **only** in `VM.submitQuote` (`:2639`). A second caller (or a future repository consumer) would bypass it. Compare `activateWorker` (`:1606`), which does check `workerKycStatus`. | Medium | No |
| **F-4.8** | **There is no role enum and no shared role vocabulary**, only 48 string literals across two vocabularies (`CLIENT`/`WORKER` vs `"Hire a Neighbor"`/`"Offer Skills"` vs `EXISTING_CLIENT`). `"Offer Skills"` is compared by exact string in five places. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
grep -rn "enum class .*Role" app/src/main                      -> 0 (no role type exists)
grep -rn "canAccessWorkerFeatures"                              -> 1 def + 2 call sites (both gates)
grep -c "kycStatus" firestore.rules                             -> 1 (line 85, helper only)
grep -rn 'worker_kyc' functions/src | grep '\.set(|\.add('       -> 0 (never created server-side)
grep -rn 'collection("\w+")\.document(' app/src/main           -> 3 collections only
grep -rn "syncProviderToFirestore"                              -> 1 caller (VM:2103)
```

**Not executed:** the rules themselves. F-4.1/F-4.2/F-4.3 are **static** conclusions from reading
`firestore.rules`; they must be confirmed in the emulator, which R22 owns. The 349 backend tests do
not cover rules.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R6 | F-4.1/F-4.2 are self-forgery of KYC and training — the verification reviewer should own the remediation. |
| R7 | F-4.6 — `providers` self-write of `isActivated`/`kycStatus`. |
| R10 | F-4.7 — the worker gate is on the ViewModel, not the repository; a quote written without authorization is a bidding-integrity issue. |
| R17 | `performEscrowRelease` verifies ownership but never asks whether the *worker* was authorized; payout policy is R17's scope. |
| R22 | F-4.3 must be reproduced in the emulator; also whether the rules are ever deployed (no deploy pipeline exists — `firebase.json` declares the targets, CI only runs the emulator). |
| R20 | Admin claim provisioning (`scripts/grant-admin.js`) — operator lifecycle is R20's scope. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 4 — User Roles and Permissions |
| Role model | **Implemented but not verified** — string-typed, no enum, no central vocabulary |
| Worker authorization (client) | **Implemented and verified by inspection** — 6-condition fail-closed predicate, used at every privileged entry point |
| Worker authorization (server) | **Implemented incorrectly** — F-4.1/F-4.2: the verification documents themselves are self-writable |
| Mode switching | **Implemented**, defence-in-depth correct; **F-4.4** stale-mode writers |
| Admin authorization | **Implemented and verified by inspection** — custom claim, server-checked, client flag cosmetic |
| Escrow release authorization | **Implemented and verified by inspection** — owner-only, server-derived amount |
| Self-role-assignment | **Not applicable as a risk** — `initialRole` grants nothing (F-4.5) |
| Blocks production | **Yes — F-4.1, F-4.2** (self-forgery of the verification source of truth) |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Execution paths traced: role selection → gate predicate → UI switch → server rule/callable
- [x] Verified vs unverified separated; rules findings explicitly labelled static
- [x] Defects identified with exact rules lines (§3)
- [x] Tests recorded with real results and honest limits
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 5 (Worker Registration) is next and has not begun.
