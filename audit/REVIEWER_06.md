# REVIEWER 6 — Worker Verification

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `7b618cf`
**Scope:** identity verification (KYC documents), guarantor verification, admin review, NIN checking, and verification evidence integrity.

---

## 1. Files examined

| Path | Why |
|---|---|
| `functions/src/index.ts:2107-2140, 2190-2300, 2415-2560, 2760-2900` | verification queue, admin decision, activation gate, guarantor submission |
| `functions/src/guarantorIntake.ts:57-200` | `decideGuarantorSubmission` — the anti-fraud policy |
| `functions/src/guarantorReview.ts:530-610` | admin projection of a submission |
| `functions/src/pii.ts:48-60` | `ninFingerprint`, `looksLikeNin` |
| `app/src/main/java/com/example/util/GuarantorValidators.kt` | client-side guarantor rules |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:2083-2110, 2292-2335` | submit + refresh |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:291-320, 362-400` | remote status mapping, photo resolution |
| `firestore.rules:106-170, 326-334, 379-384` | KYC, guarantors, submissions, evidence fingerprints |
| `storage.rules:35-62` | private evidence prefixes |

---

## 2. What is actually implemented

### 2.1 Guarantor intake is the most rigorous code in the repository

`submitGuarantorVerification` (`index.ts:2760`) and `decideGuarantorSubmission`
(`guarantorIntake.ts`) form a genuine anti-fraud gate. Verified behaviours:

- **Consent is proven, not asserted.** A `YYYY-MM-DD` policy version is required, and a receipt
  must already exist at `users/{uid}/guarantor_consents/{version}` — written by
  `recordGuarantorConsent`, not by the submission call itself (`:2773-2789`).
- **NIN fingerprints are computed server-side** from the typed NIN with a salted HMAC
  (`pii.ts:48-53`); the client never supplies a fingerprint.
- **Self-guarantor is refused** on NIN or phone (`guarantorIntake.ts:148-156`).
- **Distinct humans are enforced** — no shared NIN, no shared phone, no shared name+district
  (`:159-200`).
- **Exactly two guarantors**, each with both required photographs, each photo under the worker's
  own prefix (`:120-146`).
- **Submission velocity is bounded** by a time-window query (`:2836-2848`).
- **Duplicates across all workers** are detected against a bounded scan of the whole collection
  (`:2836-2866`).

**Status: Implemented and verified by inspection.** The 349 passing backend tests cover this module.

### 2.2 The client validator mirrors the server and adds a worker-phone check

`GuarantorValidators.validateGuarantor` (`:108-140`) rejects a guarantor whose phone matches the
worker's own (`:123`) or the other guarantor's (`:126`), and `validateGuarantorSet` (`:149-185`)
rejects a duplicate NIN (`:168-169`). This is client-side defence-in-depth over a server that also
enforces it — the right shape.

### 2.3 Verification writes are server-only

`guarantors` (`firestore.rules:131-152`) and `guarantor_submissions` (`:154-169`) are
`create/update/delete: if false`. Evidence fingerprints (`:326-331`) are `write: if false` and
`read` only for a fresh-auth admin. `job_secrets` (`:388-390`) is unreadable by anyone with a client.

`storage.rules:40-51` confines guarantor evidence to `users/{uid}/guarantors/**` with an 8 MB cap
and an `image/*` content-type requirement.

**Status: Implemented and verified by inspection.**

### 2.4 The worker cannot self-approve the review outcome

`refreshGuarantorVerificationStatus` (`Repository:291-320`) maps review fields **from the server
document**, and the NIN status falls through `else -> "PENDING"` — fail-closed. The admin
projection (`guarantorReview.ts:530-610`) masks NINs and mints short-TTL photo URLs rather than
returning paths.

### 2.5 The admin activation gate re-reads the source documents

`setWorkerActivationStatus` (`index.ts:2259-2300`) refuses activation unless
`worker_kyc.status == "APPROVED"` **and** `worker_training.status == "COMPLETED"`. The client cannot
talk past it.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-6.1** | **`worker_kyc` create and `worker_training` update are unconstrained, so the verification record is self-writable.** Restated from R4 (F-4.1/F-4.2) because this reviewer owns the verification domain: `firestore.rules:109` is `allow create: if isDocOwner(userId)` with **no field validation**, and the string `kycStatus` appears **exactly once** in the file (line 85, inside `isWorkerKycApproved()`). A worker can `setDoc('worker_kyc/<own-uid>', {kycStatus: 'APPROVED', status: 'APPROVED'})`. Mitigations verified: the only consumer of `kycStatus` is the `ACCEPTED_FUNDED → IN_PROGRESS` transition (`:479-481`); the client never writes this collection; the Android worker UI reads the Room profile, not this document. **Residual risk:** the document is the verification source of truth for the admin console and for `setWorkerActivationStatus`, so forgery defeats the operator's precondition check. | **High** | **Yes** |
| **F-6.2** | **The Firestore `worker_kyc` document is never created by any code, so the self-guarantor NIN check is inert and the status field is unpopulated.** `setWorkerActivationStatus` reads `status` (`index.ts:2276-2281`), `getPendingVerificationQueue` filters on `status in [SUBMITTED, UNDER_REVIEW]` (`:2120-2124`), and `submitGuarantorVerification` reads the worker's own NIN from `users/{uid}.nationalIdNumber` (`:2820`) — but `saveUserIdentity` **never uploads `nationalIdNumber`** (R3, F-3.1) and nothing ever creates the `worker_kyc` document (`index.ts:2538-2540` explicitly declines to). `workerNin` is therefore always `""`, and `ninFingerprint("")` returns `""` (`pii.ts:49-51`), which makes the NIN half of the `SELF_GUARANTOR` test (`guarantorIntake.ts:149`) never fire. **The phone half still fires**, because `saveUserIdentity` does upload `phoneNumber`. So a worker can list themselves as their own guarantor provided the phone differs. | **High** | **Yes** |
| **F-6.3** | **A worker cannot upload their own KYC identity documents.** `VM.submitWorkerKycVerification` (`:2088-2105`) requires `providers.value.find { it.id == providerId }` to already exist, and the only writers of `service_providers` are seed paths (`Repository:1849, 1869`) — no registration path creates a provider row for the authenticated uid. Combined with F-5.1 (KYC status never promoted) and F-6.2 (no `worker_kyc` document), **there is no functioning end-to-end identity-verification submission**. The rules and the review UI exist; the submitting client does not. | **Critical** | **Yes** |
| **F-6.4** | **Verification state is not restored across devices.** `toUserProfileEntity` (`FirebaseService.kt:1845`) hard-resets `workerKycStatus = "UNVERIFIED"`, `isWorkerActivated = false`, `trainingCompleted = false`. A worker verified on one device is unverified on the next, and there is no server→client read of the approved state (the `users` document does not carry it; see R3 §2.3). | **High** | **Yes** |
| **F-6.5** | **`users/{uid}/verification/{docId}` is fully owner-writable** (`firestore.rules:381`) — `create, update: if isDocOwner(userId) || isAdmin()`. Whatever the app stores there is unverified self-assertion. No field guard. | Medium | No |
| **F-6.6** | **Storage rules allow an owner to overwrite verification evidence at any time**, including after approval (`storage.rules:35-38, 40-51`: `write` for `isOwner(userId)` with no state check). The `evidence_fingerprints` machinery (`firestore.rules:326`) covers reconciliation cases, not KYC photos. An approved worker could replace the ID image behind an approval. | Medium | No |
| **F-6.7** | **Client-side validation is stricter than the server in one respect**: `GuarantorValidators:123` rejects a guarantor matching the **worker's own phone**, but `decideGuarantorSubmission` compares against `users/{uid}.phoneNumber` read from Firestore — which `saveUserIdentity` does write, so this one is genuinely enforced. Noted to record that the parity is real here, unlike the NIN case (F-6.2). | Informational | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass (guarantor intake is the best-covered module)
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**CI on PR #57 (this branch):** `Backend build and tests` **pass**, `Secret scan` **pass**,
`CodeRabbit` **pass**. `Documentation checks` and `Supply chain` **fail** — both are
`check_repo_hygiene.mjs` rejecting the tracked, invalid root `google-services.json`, which is
**pre-existing on `main`** (F-2.7) and not touched by this branch: `git diff origin/main HEAD` is
5 audit files and nothing else.

**Static checks run:**

```
grep -c "kycStatus" firestore.rules                    -> 1 (line 85, helper only)
grep -rn 'worker_kyc' functions/src | grep '\.set('     -> 0 (never created, F-6.2)
grep -n "nationalIdNumber" FirebaseService.kt saveUserIdentity -> absent (F-6.2)
grep -rn "insertProvider" app/src/main                 -> seed paths only (F-6.3)
grep -n "evidence_fingerprints" -A2 firestore.rules     -> write: if false
```

**Not executed:** the 31 rules tests (no Java for the emulator) and the Android unit tests (no
JDK). Every rules conclusion above is static and is routed to R22 for emulator confirmation.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R5 | F-5.1 is the same broken handoff seen from the registration side; F-6.3/F-6.4 complete the picture — neither half works. |
| R3 | `nationalIdNumber` is never uploaded, which is what makes F-6.2's NIN check inert. |
| R7 | `service_providers.kycStatus` is the catalogue-side flag and the only one anything writes. |
| R14 | Evidence-photo overwrite (F-6.6) is an upload-integrity issue. |
| R22 | F-6.1 needs emulator reproduction; no deploy pipeline exists for rules or functions. |
| R23 | Third-party (guarantor) PII handling: masked NINs, salted fingerprints, 48h SLA — worth recording as a strength in the privacy review. |
| R29 | `worker_kyc` never created and dead verification methods are release-hygiene items. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 6 — Worker Verification |
| Guarantor intake policy | **Implemented and verified by inspection** — the strongest module audited so far |
| Duplicate / self-guarantor detection | **Partially implemented** — phone leg live, NIN leg inert (F-6.2) |
| Verification evidence privacy | **Implemented** — server-only writes, private prefixes, masked projection |
| Evidence integrity after approval | **Implemented incorrectly** — owner can overwrite (F-6.6) |
| KYC submission from the client | **Missing entirely** — F-6.3 |
| Verification state restoration | **Missing entirely** — F-6.4 |
| Verification record integrity | **Implemented incorrectly** — F-6.1, F-6.2 |
| Admin activation gate | **Implemented and verified by inspection** |
| Blocks production | **Yes — F-6.3 (Critical), F-6.1, F-6.2, F-6.4** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Execution path traced: submit → server policy → review → activation → restore
- [x] Verified vs unverified separated
- [x] Missing/defective identified (§3), including the inert NIN check traced to its two causes
- [x] Tests recorded with real results, CI status and honest limits
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 7 (Skills and Service Categories) is next and has not begun.
