# REVIEWER 3 — User Profiles and Account Management

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `7b618cf` (audit branch at `61ca92a`)
**Scope:** client and worker profiles, profile creation, editing, persistence, validation, account lifecycle.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/data/db/Entities.kt:513-553` | `UserProfileEntity` — fields and **default values** |
| `app/src/main/java/com/example/data/db/Daos.kt:388-404` | profile insert/update semantics and conflict handling |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt:1757-1880` | `saveUserIdentity`, `fetchUserIdentity`, `toUserProfileEntity` |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:463-529` | `saveUserProfile`, `saveWorkerSkills`, identity mirroring, dead phone-lookup path |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:3275-3311` | `resolveAuthenticatedProfile`, `resolveRestoredProfile` |
| `app/src/main/java/com/example/util/ProfileValidators.kt` | phone, backup-contact, photo validators |
| `firestore.rules:346-380` | `users/{userId}` read/create/update/delete rules |
| `app/src/test/java/com/example/data/UserProfilePersistenceTest.kt` | profile persistence tests |

---

## 2. What is actually implemented

### 2.1 Profile identity is UID-keyed and fail-closed

`resolveRestoredProfile` and `resolveAuthenticatedProfile` (`ViewModel:3275-3311`) both refuse a row whose
`id != authenticatedUid`, and both refuse `DEMO_PROFILE_ID`. A brand-new identity is built with
`UserProfileEntity(id = authenticatedUid, …)` and deliberately carries **no** `copy()` from any other
record — so a returning user never inherits a stranger's fields.

**Status: Implemented and verified by inspection** (plus `RestoreSessionIdentitySecurityTest`, 5 tests).

### 2.2 Persistence is insert-or-update, never delete-and-replace

`UserProfileDao.insertUserProfile` (`Daos.kt:395-404`) is `@Transaction`: `insertProfileIfAbsent`
(`OnConflictStrategy.IGNORE`) then `updateExistingProfile` (`OnConflictStrategy.ABORT`). When neither
succeeds — which happens when **a different profile already owns the unique phone number** — it throws
`IllegalStateException("profile_conflict")` rather than resolving the conflict by deleting a row.

**Status: Implemented and verified by inspection.** This is the correct behaviour and the comment says
why: a unique-index conflict must never be resolved by destroying another account's row.

### 2.3 Server-side identity is intentionally narrow — and the entity's fake PII is never uploaded

`saveUserIdentity` (`FirebaseService.kt:1757-1781`) writes **only** `uid`, `phoneNumber`, `fullName`,
`district`, `initialRole`, `currentActiveMode`, `isOnboardingCompleted`, `avatarUrl`,
`backupContactName`, `backupContactPhone`, `updatedAtTimestamp`.

It does **not** upload `nationalIdNumber`, `momoNumber`, `momoProvider`, `walletBalanceDisplay`,
`latitude`, `longitude` or `address`. Those therefore cannot leak from the defaults in §3.1.

### 2.4 The `users` rule prevents privilege escalation

`firestore.rules:346-380`: read is owner-or-admin; create is owner-only; update is owner-only **and**
denied if the diff touches `workerKycStatus`, `isWorkerActivated`, `isProviderActivated`, `admin` or
`trainingCompleted`; delete requires owner **and** `hasFreshAuth()` (recent sign-in). Consent receipts
are `allow write: if false` — admin-SDK only.

**Status: Implemented, rules not executed locally** (no emulator — see §4).

### 2.5 The unbound phone-lookup recovery path is dead code, deliberately

`fetchUserIdentityByPhoneFromServer` (`Repository:523-525`) has **zero callers**; the device-local
counterpart and its DAO query were removed. The comment explains that profiles must never be selected by
a mutable field, and that the remote variant may only ever feed display. Verified: no caller exists.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-3.1** | **`UserProfileEntity` carries hard-coded identity and financial defaults**: `fullName = "Sarah Namukasa"`, `phoneNumber = "+256 772 198 420"`, `nationalIdNumber = "UG-8829104-B"`, `momoNumber = "+256 772 198 420"`, `momoProvider = "MTN_MOMO"`, **`walletBalanceDisplay = 185.0`**, `isOnboardingCompleted = true`, and `id = "user_default_me"`. `resolveAuthenticatedProfile` (`ViewModel:3298-3309`) constructs a real profile **without** overriding `nationalIdNumber`, `momoNumber`, `momoProvider` or `walletBalanceDisplay`, so a newly created account **inherits these values**. `toUserProfileEntity` (`FirebaseService.kt:1835-1856`) has the same gap on the restore path. **Mitigations verified, which is why this is not Critical:** no UI reads `walletBalanceDisplay` (grep: zero reads outside entities/DAOs/docs); `saveUserIdentity` never uploads any of these fields; and the local cashout path reads the ledger, not the profile. **Residual risk:** a fake national ID and a fake MoMo number are displayed to a real new user as *their own* data, and a plausible-looking balance of UGX 185.00 attaches to every new account. If any future screen renders either field, it silently attributes another person's identity to the user. | **High** | **Yes** — a new user seeing a stranger's name/national ID/MoMo as their own is a trust and data-correctness defect, even though it is invisible to the current UI for the balance. |
| **F-3.2** | **`nationalIdNumber` defaults to a real-looking value and is not guarded by rules.** `touchesPrivilegedUserFields` (`firestore.rules:100-103`) guards KYC status and activation but **not** `nationalIdNumber`. It is also not uploaded today, so this is latent rather than live. | Medium | No |
| **F-3.3** | **`isOnboardingCompleted = true` by default** on the entity. A profile created without explicitly setting it would appear fully onboarded. All current construction sites do set it, so this is a footgun rather than a live defect. | Low | No |
| **F-3.4** | **`profile_conflict` surfaces as an exception**, not a user-facing result. A second account on the same device with a phone number already bound to another UID will hit `IllegalStateException`. Callers were not checked for a catch, so this may crash rather than explain. | Medium | No |
| **F-3.5** | **No profile-deletion UI path found.** The rule permits owner delete within the fresh-auth window, and there is an `account_deletions` collection, but this reviewer found no profile-level delete UI; account deletion is a separate flow probed in R22/R23. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass (unchanged, re-run this session)
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java here)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
grep -rn "walletBalanceDisplay" app/src/main/java/com/example/ui   -> 0 reads
grep -rn "UserProfileEntity(" app/src/main                         -> 6 sites, all examined
grep -rn "fetchUserIdentityByPhoneFromServer"                      -> definition only, 0 callers
grep -n "touchesPrivilegedUserFields" -A3 firestore.rules          -> excludes nationalIdNumber
```

**Not executed:** the 5 profile-persistence tests and the identity tests need a JDK; Android run
`45458029845` is green on `main`, which is the evidence that they pass.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R6 | `workerKycStatus` is reset to `"UNVERIFIED"` on restore rather than read from the server — worker verification state is therefore not restored from the server on a new device. Must be confirmed in R6. |
| R17 | `walletBalanceDisplay` default 185.0 is a money field; its relationship to the ledger is R17's scope. |
| R23 | F-3.1/F-3.2 (fake PII) belong in the privacy findings list. |
| R29 | Entity defaults that encode a persona (`Sarah Namukasa`, `UG-8829104-B`) should be removed before shipping a release build. |
| R4/R5 | Worker registration and role selection consume `initialRole`/`currentActiveMode`; whether `WORKER` can be self-selected without verification is R4/R6's scope. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 3 — User Profiles and Account Management |
| Profile creation (client) | **Implemented and verified by inspection**; **defective** by inheriting entity defaults (F-3.1) |
| Profile creation (worker) | **Partially implemented** — worker state fields exist and fail closed (`UNVERIFIED`, `isWorkerActivated=false`), but verification is R6 |
| Profile persistence | **Implemented and verified by inspection** — transactional IGNORE→UPDATE, refuses to delete on unique-phone conflict |
| Server identity record | **Implemented** — deliberately narrow field set; fake PII not uploaded |
| Profile editing | **Implemented** for skills/backup-contact/photo; each gated on `row.id == actorUid` |
| Rules enforcement | **Implemented**; not executed locally (no emulator) |
| Account lifecycle | **Partially implemented** — delete rule exists with fresh-auth, no profile-delete UI found |
| Blocks production | **Yes — F-3.1 only** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined, not documentation
- [x] Paths traced: entity defaults → `resolveAuthenticatedProfile` → `saveUserProfile` → DAO → server mirror
- [x] Verified vs unverified separated
- [x] Missing/defective identified (§3)
- [x] Tests recorded with real results and honest limits
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 4 (User Roles and Permissions) is next and has not begun.
