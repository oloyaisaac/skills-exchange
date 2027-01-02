# REVIEWER 24 — Offline Functionality and Synchronisation

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** what the app does when the network is not there — what it keeps, what it defers, and what
it tells the user. The queue's bookkeeping was reviewed under R21; this review asks whether the
things the app *promises* on that queue are true.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `SkillsExchangeRepository.kt:3150-3400` | the retry queue, `drainPendingActionQueue`, `reconcilePendingMirrors` |
| `SkillsExchangeViewModel.kt:930-945, 2225-2245, 2938-2942, 3060-3095, 3860-3900` | every path that reports a sync outcome |
| `app/src/main/java/com/example/util/NetworkConnectivityObserver.kt` | the connectivity signal |
| `app/src/main/java/com/example/ui/components/OfflineBanner.kt` | what the user is shown |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt:890-1100` | the four mirrors and what they return |
| `app/src/test/java/com/example/data/PendingActionDrainTest.kt` | the drain's existing coverage |

---

## 2. F-24.1 — two user-facing messages promised a retry that did not exist (MEDIUM)

The app tells the user, in two places, that failed work will be retried:

```
"Saved on this device, but the server did not accept this status change.
 It will be retried; pull to refresh if the job looks out of date."      -- VM:2230

"Dispute saved on this device, but it could not be sent to the review desk yet.
 Check your connection — it will be retried."                            -- VM:3063
```

**Nothing retried either of them.** The durable queue `drainPendingActionQueue` had exactly one
executable action type — `SYNC_SOS_INCIDENT` — and everything else fell into the "unknown type"
branch, which increments a retry counter and dead-letters at the cap. A failed job or dispute mirror
never enqueued anything at all: the boolean was read (on the dispute path) or ignored (on the job
path), a message was shown, and the row was gone.

A promise of retry that no code keeps is worse than silence. Silence makes the user suspicious; the
sentence makes them stop, which is exactly the wrong response to work that has not been delivered.

### The same defect, three layers down

While tracing it, two related problems surfaced:

1. **`syncJobToFirestore`'s Boolean was discarded on the job-creation path** (`VM:931`). A job the
   server refused was created locally, shown on the board, and never mentioned again — while the
   *status* path at `VM:2226` did check it. Two callers of one function, one contract, opposite
   handling. `check_sync_outcome_reported.mjs` enforced that mirrors *return* Boolean and never that
   anyone *reads* it, so a mirror whose result nobody consumes passed the guard exactly as a
   correctly-handled one did.

2. **Both messages were written to `quickRequestError`**, which is rendered only inside
   `QuickRequestDrawer` (`MainScreen:630`). The dispute path never opens that drawer, so its message
   was invisible; the job-creation path closes the drawer on the line *above* setting it, so that one
   was invisible too. My first attempt at this fix made the same mistake a third time.

### The fix

The queue now executes the two types it was being asked to retry:

- `ACTION_SYNC_JOB` (`"SYNC_JOB_POST"`) and `ACTION_SYNC_DISPUTE` (`"SYNC_DISPUTE"`), each enqueued
  idempotently on a derived id by `syncJobWithRetry` / `createDisputeWithRetry`.
- `drainPendingActionQueue` gained a branch per type with the *existing* cap and dead-letter rules —
  extracted into `advanceOrDeadLetter` so the cap is stated once instead of three times.
- A missing row is **not** treated as delivered: `job != null && syncJob(job)` fails, the action
  advances toward its cap, and nothing is deleted for work that was never executed.

The reporting went to the surfaces that are actually visible:

- disputes → `disputeSubmissionState` (`Error` on undelivered), which `MainScreen:728` passes to
  `EscrowAndProofSheet` as `disputeSubmissionError`. The old code set `Success` unconditionally at
  the end of the flow, so even a correct error would have been overwritten — that is fixed too.
- job creation → no message at all. The drawer is closed and there is no sheet to put one in; the
  honest signal is the banner, driven by `pendingActionCount`, which now reflects a real queue row.

`check_sync_outcome_reported.mjs` gained the missing half: every call to a mirror declared to return
Boolean must be consumed (assigned, negated, returned, or a lambda body). It found the two real
defects and correctly did not flag `{ firebaseService.syncX(it) }` inside a lambda default, whose
value *is* the lambda's result.

---

## 3. What is implemented well, and it is the reason the fix was small

- **The queue's bookkeeping was already correct.** Retry cap, dead-letter status, "never delete a
  PENDING row", `remaining` and `failedTotal` counted after the loop — all of it was right, and the
  fix reused it rather than inventing a second mechanism. R13-P2-01 and N11 did their job.
- **The SOS path was the model.** `raiseSos` sets `firestoreMirrored`, enqueues on failure, and
  `reconcilePendingMirrors` adopts anything un-mirrored across a process death. The defect was that
  jobs and disputes never joined it.
- **Connectivity is observed, not assumed.** `NetworkConnectivityObserver` reads
  `activeNetwork`/`NetworkCapabilities` on subscribe rather than trusting a cached flag, and the
  `initialValue = true` in `MainScreen` lasts one frame before the real answer arrives. I checked this
  specifically because an optimistic default would have gated the offline banner — it does not.
- **The room to be wrong was bounded.** Every path keeps the local row, so a failed mirror is a
  divergence, never data loss.

---

## 4. Recorded, not fixed

- **`flushPendingActions` is triggered only by a connectivity *reconnect* (`VM:360`).** Work queued
  while the device believes it is online but the server refuses it (a rules denial, a stale token)
  waits until the next network transition. That is a defensible trigger — a periodic worker needs
  `WorkManager` and battery budget — but it means "it will be retried" is bounded by the next flight
  mode, not by minutes. The message no longer claims otherwise.
- **`enqueueOfflineAction(actionType, payloadJson)` accepts any type and has no callers.** It is a
  general-purpose door into the queue that would put rows into the dead-letter branch by default.
  Left in place because it is public API of the ViewModel and nothing uses it; noted so that whoever
  wires it does not assume it is executable.
- **`PendingActionEntity.status = "SYNCING"` is still documented and still never written** (recorded
  under R21). The drain reads only `UNKNOWN`/`PENDING`/`FAILED` semantics, so this remains a false
  comment rather than a bug.

---

## 5. Tests added

Four, in `PendingActionDrainTest` (5 → 9):

| Test | Pins |
| --- | --- |
| a queued job mirror is attempted and leaves the queue on success | the new branch executes rather than dead-letters |
| a failing job mirror is retried to the cap and then dead-lettered | the existing cap governs the new type, not a new one |
| a queued dispute mirror is attempted and leaves the queue on success | disputes execute too |
| a job mirror for a missing row is not deleted silently | "never delete unexecuted work" survives the new branch |

The existing five tests were unaffected: they use trailing-lambda syntax
(`drainPendingActionQueue { true }`), which binds to `syncIncident`, the first parameter — a fact I
checked rather than assumed, since inserting a parameter ahead of it would have silently changed what
they tested.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| Only SOS was executable before this change | `filter { it.actionType != ACTION_SYNC_SOS }` fed the unknown branch |
| Both retry promises were false | no `SYNC_JOB_POST` / `SYNC_DISPUTE` producer existed |
| Job creation discarded the result | `firebaseService.syncJobToFirestore(createdJob)` as a statement, `VM:931` |
| `quickRequestError` is drawer-only | `MainScreen:630` is its only render site |
| Dispute success was unconditional | `disputeSubmissionState.value = DisputeSubmissionState.Success` at flow end |
| Connectivity does not default to online in practice | observer sends `isCurrentlyConnected()` on subscribe |
| The guard now catches the caller half | reports 8 consumed call sites, exits 0 |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Checked whether the user-facing claim was true before believing the comment
- [x] Verified the message surface actually renders where it is set
- [x] Confirmed trailing-lambda binding before adding a parameter
- [x] Reused the existing cap instead of adding a second one
- [x] New tests drive the new branches through injected lambdas

**REPORT VERIFIED.** Reviewer 25 (Error Handling and Reliability) is next and has not begun.
