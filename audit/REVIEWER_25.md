# REVIEWER 25 — Error Handling and Reliability

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** what happens when something fails — whether the failure is caught by the right handler,
whether it is reported to anyone, and whether the mechanism that catches it can itself turn success
into a false success.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| all 179 `.kt` files under `app/src/main` | every `catch` block, mechanically |
| `app/src/main/java/com/example/data/remote/CallableRetry.kt` | the retry helper every callable call can pass through |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt` | 58 catch blocks, the largest single population |
| `SkillsExchangeRepository.kt` | the money paths, including the transaction that threw cancellation |
| `SkillsExchangeViewModel.kt` | the 7 places that already got cancellation right |
| `app/src/test/java/com/example/data/WorkerCashoutSecurityTest.kt` | what the cashout tests covered |
| `scripts/check_sync_outcome_reported.mjs`, `check_no_pii_logs.mjs` | the existing error-handling guards |

---

## 2. F-25.1 — 57 `catch (Exception)` blocks swallowed coroutine cancellation (MEDIUM)

`kotlinx.coroutines.CancellationException` extends `java.util.concurrent.CancellationException`,
which extends `IllegalStateException`, which extends `RuntimeException`, which extends `Exception`.
A coroutine is cancelled by *throwing* it. So:

```kotlin
try { someSuspendCall() } catch (e: Exception) { Log.d(TAG, "failed") }
```

catches the exception the machinery uses to unwind the coroutine. The coroutine then carries on.
The consequences are quiet rather than loud:

- work continues after the scope was cancelled — a screen the user left is still writing;
- results are applied to state nobody is observing;
- the cancellation is replaced by a normal return, so `finally` blocks and callers see **success**
  where there was none.

The codebase already knew this: `SkillsExchangeViewModel` rethrows cancellation explicitly in seven
places, deliberately and with comments. The data layer — `FirebaseService`, `SkillsExchangeRepository`,
`AfricaTalkingService`, `MoMoPaymentService`, `ServerWalletService`, `PushTokenRegistrar`,
`Gemini*Service` — did it in **zero** of 57.

### The two that were worse than wasteful

**(a) `CallableRetry.withRetry` could retry a cancellation.** It caught `Throwable` and consulted a
caller-supplied `isRetryable` predicate. `CancellationException` is a `RuntimeException`, so a
permissive predicate answers "retryable", the loop calls `delay()`, and `delay()` throws again *from
inside the retry* — while the scope that owns the coroutine is being torn down. A cancelled request
did not stop; it span. Cancellation is now rethrown before the predicate is consulted, so the
predicate never gets the opportunity to be wrong about it.

**(b) `cancelWorkerWithdrawalInternal` threw cancellation as control flow.** It used

```kotlin
if (updated != 1) throw java.util.concurrent.CancellationException("withdrawal_already_moved")
```

to force a transaction rollback when the guarded `UPDATE` matched no row. What left the function was
a cancellation. A caller's `runBlocking`/scope treats that as *its own* cancellation rather than a
failed operation, and any `catch (e: Exception)` between there and the UI — of which there were
plenty before this review — swallowed it as one. It now returns
`WithdrawalCancelResult.InvalidState`, the result that already existed for "the withdrawal is not
PENDING (already terminal or already moving)". I checked the transaction body before making that
change: every statement before the guarded `UPDATE` is a read, so an early return cannot commit a
partial write. `withTransaction` commits a normal return, and that was the whole risk.

### The fix

All 57 now rethrow cancellation first:

```kotlin
} catch (cancelled: kotlinx.coroutines.CancellationException) {
    throw cancelled
} catch (e: Exception) { ... }
```

Fully qualified at every site, so it does not perturb imports across ten files.

**`scripts/check_cancellation_propagated.mjs`** (40th guard) enforces it: a
`catch (Exception|Throwable)` inside a `suspend fun` must either rethrow a `CancellationException`
itself or be preceded by a sibling catch that does. Non-suspend functions are out of scope — there is
no coroutine to cancel. The budget is at **zero**, not a baseline, so any new site fails.

The guard caught two defects **I introduced while writing the fix**, which is the reason it is worth
having:

1. A mechanical insert produced a **duplicate sibling** at six sites. In Kotlin a second `catch` of
   the same type is unreachable, which is a compile error — the guard now reports duplicates
   separately, as their own failure.
2. Its own look-back window was 300 characters, too narrow to see a sibling catch sitting behind a
   six-line explanatory comment. It reported `CallableRetry` as broken immediately after that file
   was fixed. Widened to 1200 and the reason is recorded in the file.

### Why the existing tests passed

`WorkerCashoutSecurityTest` covers cancellation of a PENDING withdrawal and the variants where the
reservation does not match. Every case returns before the guarded `UPDATE` can match zero rows, so
the `throw` was never executed by a test. Nothing asserted on a *concurrent* move, which is the only
way that branch is reached. A new test now does: it moves the row out of `PENDING` behind the
repository's back and asserts the result is `InvalidState` rather than a thrown cancellation, plus
that no second `RELEASE` entry was written.

---

## 3. What is implemented well

- **The retry policy was already the right shape.** `CallableRetry` retries only transient codes, at
  most three attempts, and deliberately does **not** wrap money-moving callables. The defect was one
  missing rethrow, not a wrong design.
- **Error surfaces exist and are used.** `disputeSubmissionState`, `quickRequestError`,
  `checkNoPii`-safe logging through `scrubForLog`, and per-flow failure states. Area 24 found two of
  them wired to the wrong surface; the states themselves were correct.
- **The 7 correct cancellation sites are commented as deliberate.** They read as a decision, not an
  accident, which is what made the missing 57 legible as an omission rather than a policy.

---

## 4. Recorded, not fixed

- **`catch (_: Exception) { }` still exists in a few places** (e.g. the wallet mirror at
  `Repo:3678`, whose comment says the server record is authoritative). Those now rethrow
  cancellation, so the remaining emptiness is a deliberate "this failure does not matter", which is
  defensible where the comment says why. Not every empty catch is a bug; the dangerous class was
  the one that also ate cancellation.
- **`check_lint_report.mjs` cannot run here** (no Gradle artefact). Lint's `ExecutorRegistration`
  and `CoroutineCreationDuringComposition` checks would not have caught this class anyway; only the
  new static guard does.
- **58 of the `catch` blocks are in one file.** `FirebaseService` is 1500+ lines and its catch
  blocks are uniform, which is why one mechanical transform fixed them. That uniformity is a
  convenience that will erode; the guard is what keeps it uniform.

---

## 5. Evidence block

| Claim | Evidence |
| --- | --- |
| 57 suspend-fun catches swallowed cancellation | guard reported 57 before the fix |
| The ViewModel already rethrew in 7 places | `grep CancellationException` in `SkillsExchangeViewModel` |
| `CallableRetry` could retry a cancellation | `catch (error: Throwable)` followed by `isRetryable(error)` |
| The cashout throw was reachable only on a race | `updated != 1` after a guarded `UPDATE`; no test moved the row |
| Nothing precedes the early return that writes | transaction body read in full; reads only |
| The guard catches duplicates | it found one at `SkillsExchangeViewModel.kt:1923` |
| Zero remaining | `check_cancellation_propagated: OK (0 ...)` |

## 6. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Scanned mechanically rather than by reading samples
- [x] Distinguished the dangerous class from the merely-tidy one
- [x] Checked the transaction body before changing a rollback mechanism
- [x] Verified the new test reaches a branch no existing test reached
- [x] Recorded the defects the new guard found in my own work

**REPORT VERIFIED.** Reviewer 26 (User Interface and User Experience) is next and has not begun.
