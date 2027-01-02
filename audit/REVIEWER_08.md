# REVIEWER 8 — Client Job Creation

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `f2a18ca` (post-#57 merge)
**Scope:** job post creation, ownership binding, money computation at creation, input validation, doorstep PIN, photo upload, and server-side dispatch.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/data/db/Entities.kt:201-300` | `JobPostEntity` — ownership fields, money fields |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:565-695` | `addJobPost` — the creation boundary |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:61-70, 693-696, 802-847` | `FilterState`, `setDistrict`, `postQuickJob` |
| `app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt:438-520, 740-770` | the creation UI and its `canContinue` gate |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt:590-617` | UI → ViewModel wiring |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt:878-943, 1724-1740` | `syncJobToFirestore`, `syncProviderToFirestore`, `initiateMoMoCollection` |
| `functions/src/index.ts:1890-1935` | `onJobCreated` server dispatch |
| `app/src/main/java/com/example/util/JobMoney.kt` | money decomposition |
| `app/src/test/java/com/example/data/JobAuthorshipF4SecurityTest.kt` | creation security tests |

---

## 2. What is actually implemented

### 2.1 Ownership binding is fail-closed and correct

`addJobPost` (`Repo:596-600`) resolves the owner through
`resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)` and **returns `null` — persisting
nothing — when there is no authoritative uid**. `postedByUid` is written from that value; the fields
set explicitly to `null` are `assignedProviderId`/`assignedProviderName`.
`postedByResident = "You ($district)"` is stamped as display text only, with a 15-line docstring
(`Entities.kt:211-222, 224-228`) forbidding its use as an authorization key.

**Status: Implemented and verified by inspection** (`JobAuthorshipF4SecurityTest` covers it).

### 2.2 Money is computed once, centrally, and refuses unrepresentable values

`addJobPost` refuses the whole creation when `JobMoney.split(...)` returns `null` (`Repo:607`), so a
job cannot exist with a total that cannot be represented. `budget` is stored as the **grand total**
(`:640`), and the components (`laborTotal`, `materialsSubtotal`, `platformFee`, `grandTotal`) are all
persisted. The drawer independently re-checks `JobMoney.split` before calling through
(`QuickRequestDrawer.kt:750-753`) and shows a pricing error rather than posting.

**Status: Implemented and verified by inspection.**

### 2.3 Job IDs cannot collide

`LocalIds.of("job")` (`Repo:603`) replaces the previous millisecond-only scheme, with a comment
explaining that a same-tick post used to overwrite the first Firestore document.

### 2.4 The doorstep PIN is generated locally and registered server-side

A 4-digit PIN is generated at creation (`:613`), stored on the job, and handed to
`registerDoorstepPin` (`:661`) so that verification never depends on a caller-supplied value. The
server copy lives in `job_secrets`, which is `read, write: if false` for all clients
(`firestore.rules:388-390`).

**Status: Implemented and verified by inspection** (the PIN *verification* flow is R11/R18's scope).

### 2.5 Payment initiation fails closed

`initiateMoMoCollection` (`FirebaseService.kt:1724-1732`) is a hard-coded failure returning
`"Collections are unavailable pending payment safety review."` with `FAILED_PRECONDITION`, and
`getMoMoCollectionStatus` returns a fixed `NEEDS_RECONCILIATION`. No code path can start a payment
from the client today.

**Status: Implemented — deliberately disabled, fail-closed.**

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-8.1** | **A job can be created with a sentinel district string, and nothing downstream rejects it.** `FilterState.district` defaults to the literal `"Current Location"` (`VM:62`). `postQuickJob` (`VM:814`) reads `filterState.value.district` and passes it straight to `addJobPost`, which never validates it. The drawer's `canContinue` gate (`QuickRequestDrawer.kt:516-520`) validates **only** title, description and budget — step 2 and step 3 are unconditionally `true`. So if the resident never grants GPS and never picks a manual district, the job is persisted with `district = "Current Location"`. Consequences traced: (a) the job is stored and synced to Firestore with that string; (b) the server `onJobCreated` queries `providers.where("neighborhood","==",district)` (`index.ts:1902-1906`), matching **nobody**; (c) the client's own list filter compares the same way. **The job is posted into a district that does not exist and receives no dispatch.** In practice GPS or onboarding usually sets a real district, which is why this is High rather than Critical — but nothing *guarantees* it, and the failure is silent. | **High** | **Yes** |
| **F-8.2** | **Every job is stamped with a hard-coded MoMo number that belongs to nobody.** `addJobPost` writes `momoPhoneNumber = "+256 772 198 420"` (`Repo:656`) for every job regardless of the creator — the same number that R3 found baked into `UserProfileEntity` and `ServiceProviderEntity`. The same literal appears at `Entities.kt:277` as the column default (`AppDatabase.kt:206 DEFAULT '+256 772 198 420'`). The code openly flags it: *"The hardcoded `momoPhoneNumber` below is left untouched — payment contact is a separate finding"* (`Repo:573-575`). **Verified mitigation:** the job's number never reaches a payment call, because `initiateMoMoCollection` fails closed and always will until the payment review completes. **Residual risk:** the value is synced to Firestore (`FirebaseService.kt:908`), so a real deployment carries a stranger's phone number on every job document, visible to any party the `jobs` rule admits. | **High** | **Yes** — until the payment path is re-enabled, this is a data-correctness and privacy defect rather than a money defect. |
| **F-8.3** | **The server's SMS dispatch can never match a real provider.** `onJobCreated` selects providers with `.where("neighborhood","==",district).where("kycStatus","==","APPROVED")` (`index.ts:1902-1906`), but `syncProviderToFirestore` (`FirebaseService.kt:929-941`) writes an 11-field payload that **omits `kycStatus` entirely**. No Firestore provider document therefore carries that field, so the compound query returns zero rows for every job and no SMS alert is ever sent. | **High** | **Yes** — the offline-worker notification channel is inert. |
| **F-8.4** | **The server substitutes a fictional district when the field is empty.** `const district = job.district \|\| "Sunnyside"` (`index.ts:1896`). `"Sunnyside"` is a demo/seed neighbourhood (27 occurrences across source), not a Ugandan district. An empty or missing district silently becomes a place name in the SMS body and the provider query. | Medium | No |
| **F-8.5** | **The dispatch SMS renders UGX amounts with a dollar sign.** The template is `` `...[SkillsExchange Alert] New ${district} Job: '${jobTitle}' ($${budget}). ...` `` (`index.ts:1919`). `budget` is whole Uganda shillings (R05-P2-03 made every stored amount whole UGX). A worker reading the alert sees `$120000` for a UGX 120,000 job. | Medium | No (channel is inert per F-8.3, but this is the text that ships the moment F-8.3 is fixed) |
| **F-8.6** | **No client can reach the `APPROVED` provider state outside the seed data.** `ServiceProviderEntity.kycStatus` defaults to `"APPROVED"` (`Entities.kt:154`), so the 8 seeded demo rows are browsable. The only production writer is `VM:2100`, which sets `"PENDING_REVIEW"`. Nothing promotes a real worker to `APPROVED`. So the marketplace browses real workers **never** and demo workers **always**. This compounds F-6.3 and is the reason F-8.3 hidden: the seeded rows are the only ones that could ever satisfy a provider query. | **High** | **Yes** |
| **F-8.7** | **Photo upload failures are silently dropped.** In `addJobPost` (`Repo:616-622`) a `null` return from `uploadJobPostPhoto` is skipped and the job is created with fewer photos, with no signal to the caller. The comment says "Upload photos first, persist download URLs in Room" but partial success is indistinguishable from success. Compare `resolveVerificationPhoto` (`Repo:362-373`), which correctly returns `null` so the caller aborts. | Medium | No |
| **F-8.8** | **`budget` is stored as the grand total, so the column named "budget" is not the resident's budget.** `budget = grandTotal` (`Repo:640`) while the drawer's user-entered budget is used only as an input to `JobMoney.split`. Any reader that displays `budget` as "the resident's budget" shows a different number from what they typed. Not a defect in itself — but the naming invites the mistake, and `grandTotal` is also stored separately. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
grep -n "addJobPost" callers                       -> VM:815 only
grep -n "Current Location" (FilterState default)   -> VM:62, no validator anywhere
grep -n "canContinue" QuickRequestDrawer            -> step 2/3 both `true`
grep -rn "momoPhoneNumber = \"" Repo                -> 8 hard-coded literals
grep -c "kycStatus" in syncProviderToFirestore      -> 0  (F-8.3)
grep -rn 'kycStatus = "APPROVED"' app/src/main      -> 0 writers (F-8.6)
grep -n "Sunnyside" functions/src                   -> index.ts:1896 fallback
```

**Existing coverage:** `JobAuthorshipF4SecurityTest`, `JobStatusAttributionF6SecurityTest`,
`JobStatusAuthorizationSecurityTest` — creation authorship, attribution and transitions. **No test
covers district validity, the hard-coded MoMo number, or the provider-dispatch query shape**, which
is why F-8.1–F-8.4 survived.

**Not executed:** Android unit tests (no JDK here); CI run `45471376010` is the evidence base.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R9 | F-8.1 and F-8.3 are discovery/dispatch failures; matching is R9's scope. |
| R7 | The drawer's category chip list is the disjoint vocabulary from F-7.1; job categories are therefore also unmatched. |
| R6 | F-8.6 is the provider-side counterpart of F-6.3 (no KYC submission path). |
| R11 | Doorstep-PIN *verification* and transition legality. |
| R16 | F-8.3 is the notification channel for new jobs. |
| R17 | F-8.2 must be resolved before the payment path is re-enabled; R17 owns money. |
| R18 | `onJobCreated` dispatch is an escrow-adjacent money notification. |
| R29 | Hard-coded phone numbers and the `"Sunnyside"` fallback are release-hygiene items. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 8 — Client Job Creation |
| Ownership binding | **Implemented and verified by inspection** — fail-closed, immutable, tests exist |
| Money at creation | **Implemented and verified by inspection** — single decomposition, refuses unrepresentable |
| Job ID uniqueness | **Implemented** — UUID-based |
| Input validation | **Partially implemented** — title/description/budget validated; district is not (F-8.1) |
| Payment contact data | **Implemented incorrectly** — hard-coded number on every job (F-8.2) |
| Server dispatch | **Implemented incorrectly** — unsatisfiable query, fictional fallback, `$` on UGX (F-8.3–F-8.5) |
| Photo upload | **Partially implemented** — silent partial failure (F-8.7) |
| Blocks production | **Yes — F-8.1, F-8.2, F-8.3, F-8.6** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Path traced: drawer → `postQuickJob` → `addJobPost` → Room → Firestore sync → `onJobCreated`
- [x] Verified vs unverified separated
- [x] Mitigations stated for every High finding (F-8.2 is not live because collection fails closed)
- [x] Tests recorded with real results and the specific coverage gaps
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 9 (Job Discovery and Matching) is next and has not begun.
