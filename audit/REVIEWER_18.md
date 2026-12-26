# REVIEWER 18 — Escrow and Job Completion Protection

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** the escrow lifecycle from prompt to release, who may move it at each step, what the client withholds from the mirror, and whether completion evidence can be claimed by the wrong party.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `firestore.rules` 60-100 (`escrowTransitionAllowed`, `jobMoneyPinned`), 596-670 (`match /jobs` Cases 1-5) | the server boundary for every escrow and status move |
| `firestore.rules` 313-325 (`match /disputes`) | filing and resolution |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:736-818` | `updateEscrowStatus` and the status write it drives |
| `app/src/main/java/com/example/data/remote/JobSyncPolicy.kt` | what the client withholds from the mirror |
| `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt` | the sheet, and who is offered its buttons |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:1117-1125` | the `RELEASED_TO_WORKER` refusal |
| `functions/src/escrowRelease.ts`, `functions/src/index.ts:841-980` | release policy and the server release |
| `app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt`, `EscrowGatingComposeTest.kt`, `RatingAuthorizationSecurityTest.kt` | existing coverage |

---

## 2. What is actually implemented

### 2.1 Release is separated from status, correctly

Three independent guards keep `RELEASED_TO_WORKER` server-owned:

1. `SkillsExchangeViewModel.updateEscrowStatus` returns early for it, with the reason spelled out
   ("must come from releaseEscrow(), never from the sheet").
2. `SkillsExchangeRepository.updateEscrowStatus` refuses it again unless `serverConfirmed` is true.
3. `JobSyncPolicy.SERVER_ONLY_ESCROW_STATUSES` withholds `escrowStatus` from the mirror when it holds
   that value, so the write would not even be attempted.

This is the right shape: the refusal is enforced at the layer that owns the decision and repeated at
the layer that could bypass it, rather than relying on the sheet not having the button.

**Status: Implemented and verified by inspection.**

### 2.2 The server's escrow transition matrix is narrow and named per actor

`escrowTransitionAllowed()` permits an unchanged value, or `WORK_IN_PROGRESS`/`PROOF_SUBMITTED` for
the assigned worker, or `QUOTE_PENDING`/`DEPOSIT_PROMPTED` for the owner. `jobMoneyPinned()` freezes
`grandTotal`, `platformFee`, `laborTotal`, `materialsSubtotal` and `budget` the moment a collection is
linked. The `jobs` update rule pins `postedByUid`, refuses any change to the server-owned field set
while `activeCollectionId` is set, and only then evaluates the five named lifecycle cases. Every case
names its actor.

**Status: Implemented and verified by inspection.**

### 2.3 Disputes cannot be filed on someone else's behalf and cannot be self-resolved

`create` binds `reportedBy` to the caller's uid; `update` and `delete` are admin-only, so a
resolution can only arrive through the admin-gated callable. The client mirror
(`syncDisputeToFirestore`) is therefore creating only.

**Status: Implemented and verified by inspection.**

### 2.4 F-18.1 — the resident could claim the worker's completion evidence (MEDIUM, fixed)

`EscrowAndProofSheet` renders from `job.escrowStatus` and takes **no role parameter at all**. Both
parties are shown the same "Begin Labor" and "Submit Proof" buttons, because the sheet does not know
who is looking.

`updateEscrowStatus` then wrote whatever it was handed to the local row. The status write
immediately below it in the same function has always resolved the actor and refused a non-owner —
this one had no actor check whatsoever. So the job owner could record `WORK_IN_PROGRESS` ("the worker
has started") and `PROOF_SUBMITTED` ("the worker submitted completion evidence") on the worker's
behalf, with no evidence captured. Locally that shows an unearned proof-submitted badge, and
`JobHistorySheet` filters on `escrowStatus`, so the record claims work that never happened.

`firestore.rules` was already correct — `escrowTransitionAllowed()` reserves both states for the
assignee — so the mirror was denied at the server and the denial swallowed. That makes this the
local/server divergence pattern this codebase has fixed repeatedly rather than a data breach. It is
still the party who pays being able to assert the other party's work is finished-and-proven.

**Fixed:** the repository refuses both states unless the resolved actor is the assigned worker,
matching the rule exactly (urgent and legacy uid fields both consulted, as the rule does). The sheet
gained `canClaimWorkProgress` (defaulted `false`, so an un-updated caller shows nothing rather than
everything) and does not render the three buttons unless the viewer is the worker; `MainScreen`
computes it from the authenticated profile id.

### 2.5 Recorded, not fixed

- **`CASH_SETTLEMENT_ACKNOWLEDGED` has no server counterpart.** `updateEscrowStatus` accepts it and
  produces a notification, but `escrowTransitionAllowed()` does not name it, so the mirror is
  denied. A cash-settled job therefore records the settlement locally only. Not changed: the
  correct fix is a decision about whether cash settlement is a first-class path or should not be
  writable from the sheet at all, and either answer changes the money model rather than a permission.
- **Doorstep PIN writes escrow state in SQL** (`Daos.kt:196` sets `escrowStatus =
  'WORK_IN_PROGRESS'` together with `isDoorstepVerified = 1`). That path is PIN-gated server-side,
  but it is a second writer of the field this review just gated, and it writes a display-string
  status (`'In Progress'`) alongside it — see F-11.1/R11 for the vocabulary problem this shares.

---

## 3. Why the existing tests passed while F-18.1 was live

`EscrowGatingComposeTest` and `AccessibilitySemanticsTest` construct the sheet and assert what it
renders for a given `escrowStatus`; neither passes a viewer identity, because the composable has no
parameter to pass. `JobSyncPolicyTest` correctly proves the client withholds terminal escrow states —
which is why release was never the exposure. Nothing tested the *other* direction: who may claim the
non-terminal states that are legitimately client-mirrored. The gate that existed (owner-gated status
write) was tested; the gate that did not (escrow write) was not, and the asymmetry between two
adjacent lines in one function was never read.

---

## 4. Fixes applied

| Finding | Change | Test |
| --- | --- | --- |
| F-18.1 | repository refuses both worker-progress states to non-workers | `EscrowProgressAuthorizationTest` |
| F-18.1 | sheet takes `canClaimWorkProgress`, default false; buttons not offered | same, third test pins the premise |
| F-18.1 | `MainScreen` computes the flag from the authenticated profile | compile + `EscrowGatingComposeTest` still passes with the default |

---

## 5. Cross-references

| Belongs to | Observation |
| --- | --- |
| R17 | F-17.1 is the release half of the same path; this is the claim half. |
| R11 | The two display-string status writers named in §2.5 are F-11.1's vocabulary defect. |
| R19 | A rating requires released escrow, so the progress states this review gated gate reputation. |
| R20 | Dispute resolution is admin-only here; F-20.x covers the admin console itself. |
| R21 | `Daos.kt:196` writing escrow state from SQL bypasses the repository policy entirely. |

---

## 6. Section 6 evidence block

| Claim | Evidence |
| --- | --- |
| Release is triple-guarded | ViewModel early return, repository `serverConfirmed`, `JobSyncPolicy` withholding |
| The escrow matrix is per-actor | `escrowTransitionAllowed()`, both branches named |
| Money is frozen once a collection is linked | `jobMoneyPinned()`, and the `activeCollectionId` clause in the update rule |
| Disputes are file-only for clients | `match /disputes` create binds `reportedBy`; update/delete admin-only |
| The owner could claim worker progress | `EscrowAndProofSheet` has no role parameter; `updateEscrowStatus` had no actor check |
| The rule disagrees with the old client | `escrowTransitionAllowed()` names the assignee for both states |
| The fix matches the rule | `EscrowProgressAuthorizationTest`, verified against pre-fix source |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Every writer of `escrowStatus` enumerated, including the SQL bypass in §2.5
- [x] The client gate and the server rule compared rather than assumed to agree
- [x] Verified vs unverified separated — no emulator or device run
- [x] Why the existing tests passed explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 20 (Admin System) is next and has not begun.
