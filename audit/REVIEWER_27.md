# REVIEWER 27 — Performance and Resource Management

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** work the app does more often than it needs to — repeated queries, subscriptions that are
never torn down, and reads that grow without a bound.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/data/db/Daos.kt` | 61 `SELECT *` statements |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt` | the one client-side snapshot listener |
| `app/src/main/java/com/example/util/NetworkConnectivityObserver.kt` | the connectivity `callbackFlow` |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | every `collect` in the app |
| `scripts/check_query_limits.mjs` | the existing bounded-read guard |

---

## 2. F-27.1 — a collector nested inside a collector that never completes (MEDIUM)

`SkillsExchangeViewModel.init` did this:

```kotlin
currentUserByUid.collect { user ->
    val userId = user?.id ?: return@collect
    repository.getNotificationsForUser(userId).collect { notifList ->
        notifications.value = notifList
    }
}
```

`currentUserByUid` is a `StateFlow`. A `StateFlow` **never completes**, so the outer `collect` never
returns. That makes the inner `collect` a child coroutine of a block that will not finish — and
nothing cancels it. On each new user (sign-in, sign-out, account switch) a **second** live Room
query starts, then a third, each still subscribed, each mapping the same rows into the same
`notifications` value. The last writer wins; the rest are pure cost.

The cost is not memory. It is CPU and I/O against SQLite: N observers of one table, all doing the
same mapping, growing with how long the screen stays open and how often the account changes. That is
the shape of defect a unit test cannot see — run it for 200 ms and there is one collector; run it
for an hour with a sign-out in the middle and there are three.

### The fix

`flatMapLatest` — which cancels the previous inner flow on each new outer emission — and which this
class **already uses three times** for exactly this shape, including to build `currentUserByUid`
itself. Extracted to a `notificationsForCurrentUser` property so the `@OptIn` sits on a declaration,
the same way the three existing ones do.

Two details that mattered:

- **`flowOf(emptyList())` needed an explicit element type.** Alone it infers `List<Nothing>`, which
  does not unify with the DAO's `Flow<List<NotificationEntity>>`. Written as
  `flowOf(emptyList<NotificationEntity>())`.
- **A null user gets an empty list**, not the previous account's notifications. The nested version
  would have left the last user's notifications on screen after a sign-out, which is the same bug
  wearing a privacy hat.

**`scripts/check_nested_collect.mjs`** (41st guard) walks each `collect { }` lambda by brace balance
and reports any flow terminal inside it. Its own selftest caught the first version of its regex,
which matched only identifier receivers and therefore **missed `repository.getNotificationsForUser(id).collect`**
— the exact form in the code it was written to check. Proven both ways: restoring `HEAD`'s
ViewModel makes it exit 1 at line 2953; the fix makes it exit 0.

---

## 3. What is implemented well, and it is most of this area

This is the best-defended area in the audit so far, and the contrast with R22 (where the index file
described nothing real) is worth stating:

| Property | Result |
| --- | --- |
| Room list reads bounded | **60 of 61** `SELECT *` carry `LIMIT`; the 61st is a single-row lookup |
| Client Firestore listeners | **exactly one**, and it is `limitToLast(200)` |
| Listener teardown | `awaitClose { listener.remove() }` — the listener cannot outlive the flow |
| Bounded chat history | `CHAT_STREAM_LIMIT` with a comment explaining the number |
| Connectivity observer | `callbackFlow` + `registerNetworkCallback` / `unregisterNetworkCallback` in `awaitClose` |
| Server-side list queries | all carry `.limit(…)` (checked under R22 while auditing the index file) |

`check_query_limits.mjs` says it plainly: *"60 list queries all carry LIMIT; 1 client listener(s)
all bounded."* That guard has been maintained, and it is the reason this review found one defect
rather than a dozen.

I also checked the one thing that looked like a leak and is not: `streamChatMessages` has a
`catch (e: Exception) { awaitClose { } }` inside a `callbackFlow`, which is legal only because the
`try` is *inside* the `callbackFlow` builder. It is.

---

## 4. Recorded, not fixed

- **`unreadNotificationCount` is recomputed on every user emission**, and it is a `COUNT` query per
  emission rather than a derived value from the notifications flow that is already in memory. It is
  a cheap indexed count and the emission rate is a sign-in event, not a keystroke, so this is not
  worth coupling two flows over — recorded so the choice is visible rather than accidental.
- **`getAllProviders()` remains deprecated but present** and is used by the seed check, which reads
  every row to decide whether to seed. It is bounded at 500 and runs once per install.
- **No baseline profiles, no `BaselineProfiles` module, no macrobenchmark.** Release build time and
  startup are unmeasured beyond the R8 gate in `android.yml`. That is a whole practice rather than a
  finding, and R29 owns release engineering.

---

## 5. Evidence block

| Claim | Evidence |
| --- | --- |
| The outer flow never completes | `currentUserByUid` is `stateIn(…, SharingStarted.Eagerly, null)` |
| Nothing cancelled the inner collector | it was a child of a `collect` that never returns |
| `flatMapLatest` was already the house idiom | 3 existing uses in the same class, incl. `currentUserByUid` |
| Bounded reads are universal | `check_query_limits: 60 list queries all carry LIMIT` |
| The chat listener is bounded and removed | `limitToLast(CHAT_STREAM_LIMIT)`, `awaitClose { listener.remove() }` |
| The guard catches the shipped defect | restoring `HEAD`'s ViewModel → exit 1 at line 2953 |

## 6. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Looked for repetition, not just memory
- [x] Verified the `callbackFlow` / `awaitClose` nesting before calling it a bug
- [x] Confirmed the idiom already existed in the same file before introducing it
- [x] New guard's own selftest caught a bug in the new guard
- [x] Said clearly where the area is already strong

**REPORT VERIFIED.** Reviewer 28 (Testing and Quality Assurance) is next and has not begun.
