# REVIEWER 11 — Job Lifecycle and Status Management

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `f2a18ca`
**Scope:** job status model, transition legality, transition authorization, audit trail, and whether the enforced state machine is the one the UI drives.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/data/db/Entities.kt:15-60, 201-300` | `JobStatus` enum, 13 states, `validTransitions`, `isValidTransition` |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:680-695, 745-790, 2757-2857` | `updateJobStatus`, escrow status mapping, `isJobTransitionAuthorized`, `transitionJobStatus`, cancel |
| `app/src/main/java/com/example/data/db/Daos.kt:103-125` | every SQL status writer |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:860-880` | `updateJobStatus` delegate |
| `app/src/main/java/com/example/ui/components/JobPipelineKanban.kt:59-60, 438-495` | the UI driver and its status vocabulary |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:641, 2009-2161` | creation and seed status values |
| `app/src/test/java/com/example/data/JobStatusAuthorizationSecurityTest.kt`, `JobStatusAttributionF6SecurityTest.kt` | transition tests |

---

## 2. What is actually implemented

### 2.1 The state machine itself is well built

`JobStatus` (`Entities.kt:15-28`) declares 13 states with an explicit `validTransitions` map
(`:34-46`) covering `DRAFT → POSTED → QUOTING → WORKER_SELECTED → ACCEPTED → WORKER_EN_ROUTE →
ARRIVED → IN_PROGRESS → COMPLETED → PAYMENT_RELEASED`, plus `CANCELLED`, `DISPUTED` and `EXPIRED`
edges, with `DISPUTED → {COMPLETED, CANCELLED}` for resolution.

`isValidTransition` (`:54-58`) fails closed on any unrecognised value:
`fromValue(from) ?: return false`.

**Status: Implemented and verified by inspection.**

### 2.2 Transition authorization is correct and ordered defensively

`transitionJobStatus` (`:2808-2847`) resolves the authoritative actor; loads the stored row and
**ignores the caller-supplied `fromStatus` for the authorization decision** with a comment explaining
that a lying caller must not gain authorization; authorizes **before** the structural check so an
unauthorized caller learns nothing about legality; checks structure against the *stored* status; then
writes and records an audit row whose `fromStatus` is the stored value, not the claimed one.

`isJobTransitionAuthorized` (`:2757-2785`) fails closed on a null owner and on an unparseable stored
status (`:2767`), restricts client-setup transitions to the owner, and returns `false` for every
worker/admin transition.

**Status: Implemented and verified by inspection.** This is genuinely careful code.

### 2.3 Two status-writing paths are already known-bad and documented

`Repo:767-772` explicitly records that the escrow-mapping writes use display strings that are not
enum members and therefore bypass the state machine, calling the mismatch "an open correctness
item". That self-report is accurate — see F-11.1 for why it is worse than an item.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-11.1** | **The enforced state machine and the status vocabulary the app actually writes are three disjoint alphabets, so the secured transition boundary rejects every real transition.** Verified enumeration of every writer of `job_posts.status`: **creation** writes `"Requested"` (`Repo:641`); **seeds** write `"Accepted"`, `"In Progress"`, `"Review"`, `"Completed"` (`:2009-2161`); **assignment SQL** writes `'Accepted'` (`Daos.kt:106`); **doorstep SQL** writes `'In Progress'` (`Daos.kt:124`); **escrow mapping** writes `"In Progress"`, `"Review"`, `"Completed"` (`:754-758`); **kanban targets** are `"Accepted"`, `"In Progress"`, `"Review"`, `"Completed"` (`JobPipelineKanban.kt:441-446`); **cancel** writes `JobStatus.CANCELLED.value` = `"CANCELLED"` (`:2856`); **dispute** writes `"DISPUTED"` (`VM:2897`). The `JobStatus` enum accepts only `POSTED`, `QUOTING`, `ACCEPTED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`… — **`"Requested"`, `"Accepted"`, `"In Progress"`, `"Review"` and `"Completed"` are all unparseable (`fromValue` → `null`).** Consequences: (a) `isJobTransitionAuthorized` returns `false` at `:2767` for every job created by `addJobPost`; (b) `isValidTransition` returns `false` at `:55`; (c) the **only status change that can succeed through the secured boundary is cancel/dispute, and only if the stored status happens to be an enum member.** The 13-state machine is therefore decorative: no job follows it. | **Critical** | **Yes** |
| **F-11.2** | **Three writers bypass the secured boundary entirely.** `Daos.kt:106` (`assignProvider`) sets `status='Accepted'`; `Daos.kt:124` (`verifyDoorstepPin`) sets `status='In Progress'`; `Repo:776` sets the escrow-mapped display status. Each is a direct `UPDATE` with **no authorization, no structural check and no audit row** — exactly what `transitionJobStatus` exists to prevent. `Repo:776` guards ownership by hand, the other two do not. | **Critical** | **Yes** |
| **F-11.3** | **The audit trail therefore records an incomplete history.** `transitionJobStatus` inserts a `JobStatusAuditEntity`; the three direct writers insert nothing. A job's real progression (`Requested → Accepted → In Progress → Review → Completed`) leaves **zero** audit rows, while its only possible audited events are cancels and disputes. The audit table cannot be used to reconstruct what happened to any job. | **High** | **Yes** |
| **F-11.4** | **`Repo.updateJobStatus` — described as an authorized delegate — cannot succeed either.** It delegates to `transitionJobStatus` (`:692`), which returns `false` for a `"Requested"` job. The docstring promises "true only when the transition was both authorized and structurally legal"; in practice it is always false for real jobs, and its boolean is discarded by `VM:867` anyway. | Medium | No |
| **F-11.5** | **The doorstep-verification SQL is reachable and bypasses both the state machine and the PIN authority.** `Repo:916` calls `Daos.verifyDoorstepPin(jobId)` after the *local* check; `MainScreen.kt:666 → VM:1023` reach it. Whether the server callable also gates it is R18's scope, but locally the transition `→ 'In Progress'` is made by an SQL statement with no actor check. | **High** | **Yes** |
| **F-11.6** | **`isJobTransitionAuthorized` denies the worker every transition.** Even in the enum vocabulary, `WORKER_EN_ROUTE`, `ARRIVED`, `IN_PROGRESS` and `COMPLETED` all return `false` for everyone (`:2779-2783`). So a worker has no authorized way to record progress — only the SQL bypasses in F-11.2 do it. That is a deliberate fail-closed choice, correctly commented, but it means the *only* working worker-progress path is the unauthorized one. | **High** | **Yes** |
| **F-11.7** | **`JobStatus.validTransitions` is missing an edge the machine needs**: `POSTED → CANCELLED` exists, but there is no `WORKER_SELECTED → EXPIRED` or `ACCEPTED → EXPIRED` for an unresponsive hire, and no `PAYMENT_RELEASED → COMPLETED` reversal path. Minor, but recorded as policy gaps rather than defects. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
created status          -> "Requested"  (Repo:641)
JobStatus.fromValue("Requested")      -> null
JobStatus.fromValue("In Progress")    -> null
JobStatus.fromValue("Review")         -> null
JobStatus.fromValue("Accepted")       -> null
JobStatus.fromValue("Completed")      -> null
transitionJobStatus callers           -> VM:867 (kanban), Repo:692, Repo:2856 only
direct status SQL writers             -> Daos.kt:106, Daos.kt:124, Repo:776
```

**Existing coverage:** `JobStatusAuthorizationSecurityTest` and `JobStatusAttributionF6SecurityTest`
exercise `isJobTransitionAuthorized` and `transitionJobStatus` with **enum-vocabulary** fixtures —
which is exactly why they pass while the product does not: the tests construct states like
`POSTED`/`QUOTING`, and no production writer ever produces those values.

**Not executed:** Android unit tests (no JDK). CI run `45471376010` is the evidence base.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R10 | F-10.3 is the assignment half of this vocabulary defect. |
| R18 | F-11.5 — whether the server callable gates the doorstep transition. |
| R12 | Scheduling transitions depend on the same vocabulary. |
| R17 | Escrow-status mapping writes job status; F-11.2 is the money-side bypass. |
| R22 | The Firestore `jobs` rule models yet another vocabulary (`REQUESTED`/`QUOTED`/`ACCEPTED_FUNDED`/`IN_PROGRESS`), a fourth alphabet on the same concept. |
| R4 | F-4.3 relied on rule-side statuses; this finding shows the client never produces them. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 11 — Job Lifecycle and Status Management |
| State machine definition | **Implemented and verified by inspection** — 13 states, explicit map, fails closed |
| Transition authorization | **Implemented and verified by inspection** — ordered, stored-row-based, fail-closed |
| State machine *enforcement* | **Missing entirely** — three bypass writers, and no live status is parseable (F-11.1, F-11.2) |
| Audit trail | **Partially implemented** — exists, but the writers that matter skip it (F-11.3) |
| Vocabulary consistency | **Implemented incorrectly** — three alphabets on one column |
| Blocks production | **Yes — F-11.1, F-11.2, F-11.3, F-11.5, F-11.6** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Every status writer enumerated rather than sampled
- [x] Each vocabular statement verified by `fromValue` against the enum
- [x] Verified vs unverified separated
- [x] Why the existing tests pass explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 12 (Booking and Scheduling) is next and has not begun.
