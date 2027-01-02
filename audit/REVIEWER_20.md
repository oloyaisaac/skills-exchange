# REVIEWER 20 — Admin System

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** how an operator is identified, what each administrative action requires, what is recorded about it, and what remains on a device after an operator signs out.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `functions/src/admin.ts` | `hasAdminClaim`, `AdminAuditAction`, `buildAdminAuditRecord` |
| `functions/src/index.ts` 2094-2115 (`isAdmin`, `authorizeAdmin`), 2315-2420 (KYC review, activation), 2686-2800 (`resolveDispute`), 4700-4745 (`recordAdminDecision`) | every administrative callable and its audit |
| `functions/src/index.ts` 2372-2380 (activation gate reading `.status`) | the gate that decides a worker's income |
| `firestore.rules` 88-92 (`isWorkerKycApproved`), 120-155 (`worker_kyc`), 880-900 (`admin_audit`), and every `isAdmin()` use | the server boundary |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:2588-2600, 3268-3312` | `isAdminVerified`, and `logoutUser` |
| `app/src/main/java/com/example/ui/components/AdminQueueSheet.kt`, `NavigationDrawer.kt:85-505` | what an unlocked console shows |
| `app/src/test/java/com/example/data/AdminQueueDecisionsTest.kt`, `AdminDisputeDecisionsTest.kt` | existing coverage |

---

## 2. What is actually implemented

### 2.1 Authorization is a server-side custom claim, and every callable checks it

There is no client-side gate that matters. `isAdmin(context)` delegates to `checkAdminCaller`, which
requires `token.admin === true`; `authorizeAdmin` throws `permission-denied` and returns the operator
uid for attribution. Every administrative callable begins with one of those. The Android side has an
`isAdminUnlocked` flag, and it is correctly described in `admin.ts` as a UI convenience that "was
never an authorization boundary, and still is not".

`hasAdminClaim` reads the token through a type check rather than dot access, and the same discipline
appears in `firestore.rules`' `isAdmin()` with `.get('admin', false)` — the comment there records
that a missing claim would otherwise raise and deny the whole rule.

**Status: Implemented and verified by inspection.**

### 2.2 Administrative decisions are audited, with the actor

`recordAdminDecision` writes `{action, targetUid, actor, reason, before, after}` to `admin_audit`,
which is admin-readable and never client-writable. All nine actions in `AdminAuditAction` reach it:
`GRANT`/`REVOKE` from the provisioning script, and `KYC_APPROVE`/`KYC_REJECT`/`KYC_RESUBMIT`,
`WORKER_ACTIVATE`/`WORKER_SUSPEND` (via one ternary), and `DISPUTE_RESOLVE` from the console. The
write happens *after* the mutation — a failed target write must not produce an audit line claiming a
decision that did not happen — and a failed audit write is logged loudly rather than throwing, so a
completed decision never looks failed to the operator. Both choices are correct and both are
explained at the call site.

**Status: Implemented and verified by inspection.**

### 2.3 The worker-activation gate is real and does not self-satisfy

`setWorkerActivationStatus` refuses to activate unless `worker_kyc.status == 'APPROVED'` **and**
`worker_training.status == 'COMPLETED'`. F-4.2 already closed the training half by preventing a
worker from writing `status: 'COMPLETED'` themselves; the rules comment records that the gate reads
the same field the writer writes, which was the fix.

**Status: Implemented for training. See F-20.1 for the KYC half.**

### 2.4 F-20.1 — the KYC half of that gate can never pass (HIGH; documented, not renamed)

The KYC document carries two vocabularies. The client-submitted shape is
`{kycStatus, workerId, submissionTimestamp, photos}`, and the creation rule requires
`kycStatus != 'APPROVED'`. The admin review callable writes `{status: newStatus, ...}`. The
activation gate reads `status` and is therefore correct — but `isWorkerKycApproved()` in
`firestore.rules` reads `kycStatus`, which no writer can set to `'APPROVED'`.

So the predicate is false for every account, and both transitions behind it are unreachable:
`ACCEPTED_FUNDED → IN_PROGRESS` for the assigned worker, and the guarantor-submission create.

This is the same defect class as F-4.2, on the field two lines above the one that was fixed. The
rules suite cannot see it because its fixture seeds `{kycStatus: 'APPROVED'}` with security rules
bypassed — a state no writer in this repository produces.

**Not renamed, deliberately.** Switching the predicate to `status` would silently *enable* a
transition that has never run in production, on a build where escrow collection and payouts are both
switched off (R17). That is a behaviour change wearing a rename. The fix is one KYC vocabulary across
the client shape, the admin writer and the predicate — a migration. What was done: the split is
documented at the predicate with its full consequence, the rules fixture states that it is seeding an
unreachable state, and `check_kyc_vocabulary.mjs` pins the pair so neither half can be edited alone.
It fails a half-fix in either direction and passes only when all four sites agree.

### 2.5 F-20.2 — operator state outlived the operator's session (MEDIUM, fixed)

`isAdminVerified` is a plain `MutableStateFlow(false)` that flips only inside `verifyAdminAccess`.
`logoutUser` cleared seventeen state holders and not this one. After an administrator signed out, the
flag stayed true: the next account on that device saw the "Operator" badge, and `AdminQueueBanner`
declared decisions enabled while hiding the unlock button.

Nothing was authorized that should not have been — every callable re-checks the claim — but a
non-admin was shown the previous operator's queue, containing **other people's masked national IDs
and private document paths**, and was told they had operator access. The same omission ran through
every operator queue (SOS incidents with locations, disputes, the decision in progress), so all seven
holders are now cleared together in `logoutUser`.

### 2.6 Recorded, not fixed

- **`AdminQueueSheet` "Unlock operator console on this device"** calls `verifyAdminAccess`, which is
  the only writer of `isAdminVerified`; the label implies it grants something. It does not, and the
  banner text says so. Worth rewording to "Check operator access" so the wording does not teach the
  wrong model; not changed here because it is copy, and `check_ui_copy.mjs` tracks inline strings
  deliberately.
- **`kyc_review` writes `status` without removing a stale `kycStatus`.** Once the vocabularies are
  merged, a document may carry both; the merge must decide which wins rather than leaving two.

---

## 3. Why the existing tests passed while F-20.1 and F-20.2 were live

`AdminQueueDecisionsTest` and `AdminDisputeDecisionsTest` test the *decision* helpers (what a verdict
means) rather than the callable's authorization or the session lifecycle. F-20.1 is invisible to
every rules test by construction: the fixture writes the state that no writer produces, so the
predicate evaluates true and the transition succeeds — the test proves the rule works, not that the
state is reachable. F-20.2 needs a sign-out followed by a sign-in as a different account, which no
test does; `AuthIdentityTest` covers identity binding at sign-in but not what survives sign-out.

---

## 4. Fixes applied

| Finding | Change | Verification |
| --- | --- | --- |
| F-20.1 | split documented at the predicate and at the fixture | `check_kyc_vocabulary.mjs`, 4-case selftest, and a real half-fix confirmed to fail |
| F-20.2 | `logoutUser` clears seven operator holders | `AdminSessionStateTest`, every assertion false on pre-fix source |

---

## 5. Cross-references

| Belongs to | Observation |
| --- | --- |
| R04 | F-4.1/F-4.2 fixed the create rule and the training field; F-20.1 is the same defect one field over. |
| R05 | The activation gate is what opens a worker's income; F-20.1 blocks the KYC half of it. |
| R17 | Payouts are switched off, so F-20.1's unreachable transition is not currently load-bearing. |
| R18 | The same `.status`/`.kycStatus` split appears in `providers` (`F-4.6`). |
| R23 | Operator state on a shared device is a privacy question, not only a UI one. |

---

## 6. Section 6 evidence block

| Claim | Evidence |
| --- | --- |
| Authorization is the custom claim, not the UI flag | `isAdmin`/`authorizeAdmin`, `admin.ts` header |
| All nine audit actions reach `admin_audit` | four `recordAdminDecision` sites; the activation ternary covers two actions |
| The audit is written after the mutation, and failure does not fail the decision | `recordAdminDecision`, comment and `catch` |
| Training cannot be self-certified | rules comment for `worker_training`, F-4.2 |
| `kycStatus` can never be `APPROVED` | creation rule requires `!= 'APPROVED'`; admin writes `status` |
| `isWorkerKycApproved()` is therefore unreachable | two readers, both blocked |
| The fixture hides it | seeds `kycStatus: 'APPROVED'` with bypass |
| Operator state was not cleared | `logoutUser` before this change; seven holders |
| The fix is complete rather than cosmetic | `isAdminVerified` has exactly two assignments, `false` and the server's answer |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Every administrative action mapped to its audit call rather than sampled
- [x] The KYC split read from both writers, not from the predicate alone
- [x] Verified vs unverified separated — no operator account exists to exercise this live
- [x] Why the existing tests passed explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 21 (Database and Data Integrity) is next and has not begun.
