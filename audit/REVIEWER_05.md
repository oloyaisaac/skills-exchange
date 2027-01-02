# REVIEWER 5 — Worker Registration

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `7b618cf`
**Scope:** worker sign-up, KYC application, guarantor requirements, training, and the path from registration to an activated worker.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/data/db/Entities.kt:400-445, 480-505, 620-634` | `WorkerKycEntity`, `GuarantorEntity`, `WorkerTrainingEntity` |
| `app/src/main/java/com/example/data/db/Daos.kt:312-340, 404-460` | KYC/training/profile DAOs |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:387-465, 530-545, 1581-1630` | submission, status writes, `completeTraining`, `activateWorker` |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:2083-2110, 2214-2340, 2566-2610` | verification submit, guarantor flow, training, activation |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt:415-445` | the registration/training UI branch |
| `app/src/main/java/com/example/ui/components/WorkerVerificationStatusView.kt` | verification status rendering |
| `firestore.rules:106-170` | `worker_kyc`, `worker_training`, `guarantors`, `guarantor_submissions` |
| `functions/src/index.ts:2200-2300, 2415-2560` | admin KYC decision, activation gate, guarantor review |

---

## 2. What is actually implemented

### 2.1 The data model is complete and appropriate

`WorkerKycEntity` (`Entities.kt:409-445`) carries identity fields, ID-document storage paths, a
`status` (`NOT_STARTED` default), review timestamps/feedback, a group-photo path, a guarantor state
machine (`NOT_STARTED | DRAFT | SUBMITTED | APPROVED | CHANGES_REQUIRED | REJECTED`) and a
guarantor review timestamp.

`GuarantorEntity` (`:483-505`) adds per-guarantor NIN, three private photo paths, an explicit
`consentProvided` flag, and `ninVerificationStatus` defaulting to **`PENDING`** with the comment
"The client may only ever write `PENDING`".

`WorkerTrainingEntity` (`:620-634`) models three modules plus four named completion flags with
`status` defaulting to `NOT_STARTED`.

**Status: Implemented and verified by inspection.** The defaults are correctly fail-closed — this is
a well-designed schema.

### 2.2 Guarantor submissions are locked to server-only

`firestore.rules:154-169`: `guarantor_submissions` is `allow read` for owner-or-admin, and
`create`/`update`/`delete` are **all `if false`** — writable only by the `submitGuarantorVerification`
callable via the Admin SDK. This is the strongest rule in the file.

### 2.3 Photo paths are confined to the worker's private prefix

`isPrivatePhotoPath` (`firestore.rules:88-95`) forces `users/{uid}/guarantors/...`, and
`resolveVerificationPhoto` (`Repository:362-373`) reuses an already-uploaded path or uploads once.
Null (missing/failed upload) stops the flow before filing anything incomplete.

**Status: Implemented and verified by inspection.**

### 2.4 The registration UI has a real state machine

`MainScreen.kt:415-445` renders exactly one of three things:
`kycStatus == "APPROVED" && !trainingCompleted` → `WorkerTrainingScreen`;
otherwise `WorkerVerificationStatusView`; and the worker dashboard only when
`isWorkerApprovedAndActivated`. That is a coherent, fail-closed progression.

### 2.5 The server activation gate is correct

`setWorkerActivationStatus` (`functions/src/index.ts:2259-2300`) re-reads `worker_kyc.status` and
`worker_training.status` and refuses activation unless both are `APPROVED`/`COMPLETED`. The client
cannot talk its way past this callable.

### 2.6 Training completion is client-asserted with no module verification

`completeTraining` (`Repository:1581-1595`) calls the DAO directly. `Daos.kt:457` is
`UPDATE worker_training SET status='COMPLETED' ... WHERE userId=:userId` — it **does not** check
that the three modules were completed. `VM.completeTraining()` (`:2588-2593`) only resolves the uid.
The UI presents the button, but nothing downstream verifies the modules.

**Status: Partially implemented** — see F-5.2.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-5.1** | **No code path ever sets `user_profiles.workerKycStatus` to `APPROVED`, so a worker who is legitimately approved can never be activated — and the state that the *server* gates on is never copied back to the row the *client* gates on.** The complete evidence chain: (1) the gate `isWorkerAuthorized` reads `user.workerKycStatus == "APPROVED"` (`VM:3252`); (2) the training screen is unreachable unless `kycStatus == "APPROVED"` (`MainScreen:427`); (3) `Daos.kt:406 updateWorkerKycStatus` is the **only** writer of that column; (4) its sole call is `Repository:536-538`; (5) `Repository.updateWorkerKycStatus` has **zero callers**; (6) `activateWorker` (`:1602-1620`) *requires* `workerKycStatus == "APPROVED"` and is reached only from `activateWorkerWithGate` (`VM:2595`), which itself has **zero callers**; (7) the only live admin path, `setWorkerActivation` (`VM:2566-2571`), calls the `setWorkerActivationStatus` callable and writes **nothing** back to the local profile; (8) `toUserProfileEntity` (`FirebaseService.kt:1845`) explicitly resets `workerKycStatus = "UNVERIFIED"`; (9) `resolveAuthenticatedProfile` (`VM:3305`) hard-codes `"UNVERIFIED"` for new and `"NOT_APPLIED"` for client identities; (10) the only `owned.copy()` (`VM:3286-3293`) preserves KYC but has no writer to preserve. **Consequence:** the terminal state of worker registration — an approved, trained, activated worker — is unreachable in the client. A correctly approved worker is permanently shown the "verification pending" view and never reaches the dashboard. This is a **functional dead end in the core supply-side journey**. | **Critical** | **Yes** |
| **F-5.2** | **Training completion is self-asserted.** `Repository.completeTraining` (`:1581-1583`) writes `worker_training.status='COMPLETED'` and `user_profiles.trainingCompleted=true` with no check that the three modules were completed (`Daos.kt:457`). The four flags `platformRulesCompleted`, `escrowGuidelinesCompleted`, `customerEtiquetteCompleted`, `safetyProtocolsCompleted` (`Entities.kt:628-631`) are never read by the completion path. | Medium | No (no privilege is conferred — F-5.1 blocks that) |
| **F-5.3** | **`worker_kyc` create is unconstrained** — carried forward from R4 (F-4.1). Restated here because it is the registration document: the record that `getPendingVerificationQueue` and `setWorkerActivationStatus` treat as the verification source of truth can be created by its subject with any content. | High | **Yes** (owned by R6) |
| **F-5.4** | **Five dead registration methods remain in the repository**, all with zero callers: `submitWorkerKycApplication` (`:387`), `startKycReview` (`:402`), `requestKycChanges` (`:412`), `approveKyc` (`:427`), `rejectKyc` (`:438`). `approveKyc` in particular would set a local KYC row to `APPROVED` from client code. Nothing can invoke them today, but they are a ready-made, self-approval backdoor if any future caller is wired up. | Medium | No |
| **F-5.5** | **Two disconnected KYC stores.** `service_providers.kycStatus` (written by `VM:2100 submitWorkerKycVerification` → `PENDING_REVIEW`, plus `syncProviderToFirestore`) vs `user_profiles.workerKycStatus` (never written) vs the Room `worker_kyc` row vs the Firestore `worker_kyc` document. Four representations, no reconciler found in this review. The registration UI reads `user_profiles.workerKycStatus` (`MainScreen:424`), which is the one store nothing writes. | High | **Yes** — this is the structural cause of F-5.1 |
| **F-5.6** | **The Firestore `worker_kyc` document is never created by any code.** `grep '\.set(\|\.add('` over `functions/src` for `worker_kyc` returns nothing; `index.ts:2538-2540` says so explicitly and declines to work around it. Since `setWorkerActivationStatus` reads that document's `status` field, and the client never writes it either, the server-side verification record does not exist unless created by hand. | High | **Yes** |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
grep -rn "\.approveKyc(\|\.rejectKyc(\|\.startKycReview(\|\.requestKycChanges(\|\.submitWorkerKycApplication("
                                              -> 0 callers each (dead code, F-5.4)
grep -rn "repository.updateWorkerKycStatus"   -> 0 callers (F-5.1 step 5)
grep -rn "activateWorkerWithGate"             -> definition only (F-5.1 step 6)
grep -rn "workerKycStatus =" app/src/main     -> only Daos.kt:406 (writer) and fail-closed resets
grep -rn 'worker_kyc' functions/src | grep '\.set(\|\.add('  -> 0 (F-5.6)
grep -rn "isWorkerAuthorized" app/src/test    -> 12 assertions in 2 test files
```

**Existing test coverage of this area:**

| Test | What it asserts | Gap |
|---|---|---|
| `PhoneAuthIdentitySecurityTest.kt:87-185` | 8 assertions on `isWorkerAuthorized` — unverified/disapproved/untrained/inactive all `false`; only the fully-qualified profile `true` | Tests the **predicate**, never the **path that produces** an approved profile |
| `LegacyCurrentUserSweepSecurityTest.kt:132-163` | gate refuses `null` and the newest-Room-row | — |
| `GuarantorVerificationPersistenceTest.kt:103, 307` | guarantor rows persist; dashboard gate expression | Uses `workerKycStatus = "SUBMITTED"` as a fixture — does **not** test promotion to `APPROVED` |
| `DatabaseMigrationChainTest.kt:253` | the column survives migration | — |

**No test anywhere exercises the KYC-approved → training → activation path**, which is why F-5.1
survived 71 test files and 349 backend tests. The predicate is thoroughly tested; the road to it
is not.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R6 | Owns F-5.3 and the KYC-approval writeback design. F-5.1/F-5.5 are the registration half of the same defect R6 will see from the verification side. |
| R7 | `service_providers.kycStatus` (F-5.5) is the skills/catalogue record. |
| R17 | `activateWorker`/`setWorkerActivation` confer bidding rights, which is where money enters. |
| R22 | F-5.3 needs emulator reproduction; also F-5.6 — no deploy pipeline for rules or functions exists in this repo. |
| R3 | `workerKycStatus` reset to `UNVERIFIED` on restore (`FirebaseService.kt:1845`) was logged by R3; F-5.1 shows there is nothing to restore because nothing writes it. |
| R29 | F-5.4 dead self-approval methods should be deleted before release. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 5 — Worker Registration |
| Data model | **Implemented and verified by inspection** — fail-closed defaults, complete fields |
| Guarantor submission | **Implemented and verified by inspection** — server-only, private photo prefix, consent |
| Registration UI state machine | **Implemented and verified by inspection** — three-way fail-closed branch |
| Server activation gate | **Implemented and verified by inspection** — callable re-reads both documents |
| Client approval writeback | **Missing entirely** — F-5.1 |
| Training completion integrity | **Partially implemented** — F-5.2 |
| Verification source of truth | **Implemented incorrectly** — four disconnected stores, F-5.5/F-5.6 |
| Blocks production | **Yes — F-5.1 (Critical), F-5.3, F-5.5, F-5.6** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Execution path traced end to end: sign-up → KYC submit → admin decision → training → activation → dashboard
- [x] Verified vs unverified separated
- [x] Missing/defective identified (§3) with the full 10-step evidence chain for F-5.1
- [x] Tests recorded with real results, including the coverage gap that let F-5.1 survive
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 6 (Worker Verification) is next and has not begun.
