# REVIEWER 16 — Notifications

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `17b9bc8`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** the two notification systems in this repository, whether they agree, and what happens to
the ones nobody can read.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `functions/src/index.ts` | the eleven backend writers of `notifications` |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | twelve client writers |
| `app/src/main/java/com/example/data/db/Entities.kt` | `NotificationEntity` and its foreign key |
| `app/src/main/java/com/example/util/NotificationVocabulary.kt` | the type set and `Timestamp` conversion |
| `app/src/main/java/com/example/util/NotificationRouting.kt` | where a tap goes |
| `docs/qa/NOTIFICATIONS.md` | the R38 investigation |

---

## 2. F-16.1 — a local notification addressed to another account was a foreign-key crash (MEDIUM)

`NotificationEntity` declares:

```kotlin
@Entity(foreignKeys = [ForeignKey(
    entity = UserProfileEntity::class,
    parentColumns = ["id"],
    childColumns = ["userId"],
    onDelete = ForeignKey.CASCADE
)])
```

The drawer reads only the signed-in uid's rows. **Six call sites were addressed to other people:**

| Call site | Addressed to |
| --- | --- |
| `updateEscrowStatus` | `job.assignedProviderId` |
| `applyServerConfirmedEscrowRelease` | `job.assignedProviderId` |
| `respondToQuoteInternal` | the worker who quoted |
| `updateDisputeStatus` | `dispute.reportedBy` |
| `fileDispute` (ViewModel) | "the other party" |
| a job-status change (ViewModel) | `job.assignedProviderId` |

`NOTIFICATIONS.md` recorded this in R38 as **a dead write** — invisible rather than leaking, which is
exactly right about the read path and misses what the write does. Providers are seeded into
`service_providers`; a `user_profiles` row exists only for an account that has actually signed in
**on this device**. So the insert did not store an unread row. It **violated the constraint**.

That makes it a crash rather than litter. `updateEscrowStatus` is not inside a transaction, and its
ViewModel caller is a bare `viewModelScope.launch` with no `try`:

```kotlin
viewModelScope.launch {
    repository.updateEscrowStatus(jobId, newEscrowStatus)
    …
}
```

so the `SQLiteConstraintException` propagated to the coroutine **after the escrow transition had
already been committed**. A notification nobody could ever see was risking an operation that
mattered.

### The fix

One guard, in `createNotification` itself, so no caller can opt out by constructing an entity with
somebody else's id:

```kotlin
suspend fun createNotification(notification: NotificationEntity): Boolean {
    val recipient = notification.userId
    if (recipient.isBlank()) return false
    if (db.userProfileDao().profileExists(recipient) == 0) return false
    db.notificationDao().insertNotification(notification)
    return true
}
```

`profileExists` is a new one-shot `SELECT EXISTS(…)` suspend query — the answer is needed *now*, not
as a Flow. That is also the only kind of row the drawer can display, so nothing renderable is lost: a
notification for another account is the server's job (`sendUserPush` plus the `notifications`
collection), not a local write pretending to deliver one.

Every caller already ignored the return value, so changing it to `Boolean` broke nothing.

### Verification

`NotificationRecipientF16Test` drives the **real database with foreign keys enforced**, which is the
only honest way to say "this no longer throws":

| Test | What it pins |
| --- | --- |
| an undeliverable notification is refused, not thrown | returns normally, stores nothing |
| the raw DAO insert still throws | the guard is load-bearing, not decoration — if Room ignored the constraint the original defect could not have existed |
| the device's own account is still stored | the fix did not simply disable notifications |
| a blank recipient is refused | cannot satisfy the constraint at all |
| the drawer never reads another account's rows | so a future change cannot "fix" this by widening the read |

`check_notification_recipient.mjs` (47th guard) pins the shape: recipient non-blank, recipient in
`user_profiles`, insert after both. Proven on the shipped file — two problems on `origin/main`, none
on the fix.

---

## 3. What R38 already fixed, verified rather than taken on trust

| Claim | Verified? |
| --- | --- |
| The two vocabularies overlapped in exactly one value, so ten of eleven backend types routed to `NONE` | yes — `NotificationVocabulary` now declares both sets; `check_notification_vocabulary.mjs` fails when the backend writes an undeclared type |
| `createdAt` is a Firestore `Timestamp` against the client's `Long` | yes — `NotificationVocabulary.createdAtMillis` is that conversion, and the DAOs sort by it |
| Kotlin block comments nest, and a KDoc containing `/*` silently ended the file | yes — `check_comment_nesting.mjs` catches both directions, with the quote-aware control that stops it reporting five innocent files |
| `fileReport` addresses `userId: "safety_desk"`, which no device owns | yes — `isAddressed` treats it as not an addressee, so a client that starts reading the collection does not render it as somebody's notification |

---

## 4. The gap that remains, and it is the important one

**Nothing on the client reads the server's `notifications` collection.** Verified: the only
occurrence of `notifications` in `FirebaseService` is inside a comment about push tokens. Every
server-written notification is **written and never fetched**. `sendUserPush` is the only path to a
user, it is best-effort and one-shot, and it leaves nothing in the app afterwards.

This is a missing client capability, not a denied one — `firestore.rules` permits a signed-in user to
read rows whose `userId` is their own uid. Building it is a data-flow change to the sign-in/sign-out
lifetime and needs its own tests; R38 recorded it and deliberately did not attempt it, and I agree
with that call.

**It is not a security finding.** It means notifications are less durable than they look, not that
data is exposed.

---

## 5. Delivery channels, restated with what is actually verified

| Channel | Implemented | Verified |
| --- | --- | --- |
| FCM per-device token | yes, with stale-token pruning | callable + payload exercised; **no real send** |
| FCM `user_{uid}` topic fallback | yes | same |
| District broadcast | yes | same |
| In-app drawer (Room) | yes | routing, vocabulary, **and now recipient integrity** |
| Server → in-app drawer | **no** | — |

Two platform details worth recording because they make "we sent it" and "the user saw it" different
facts on Android 13+:

- `FCMService` does not check `POST_NOTIFICATIONS` before calling `notify`. A notification posted
  without the runtime grant is dropped silently.
- The manifest declares no `default_notification_channel_id`, and every `admin.messaging()` call
  passes a `notification:` payload. A notification-mode message is drawn by the SDK itself when
  backgrounded, so it lands in FCM's fallback channel rather than one of the app's three named
  channels.

Neither is verified by observation: no push has been sent from this environment.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| The foreign key exists | `@Entity(foreignKeys = …, childColumns = ["userId"])` |
| Six sites addressed another account | enumerated in §2, each by function name |
| Providers have no `user_profiles` row here | providers are seeded into `service_providers`; a profile is written for the signed-in account |
| The exception was uncaught | `updateEscrowStatus` has no transaction; its ViewModel caller is a bare `launch` |
| The guard is load-bearing | the raw DAO insert still throws for an unknown uid |
| The server collection is never read | no `notifications` read in `FirebaseService` |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Verified R38's claims rather than citing them
- [x] Corrected a previous review's classification (§2.6 "dead write" → crash) with the reason
- [x] Distinguished the remaining gap from a security finding
- [x] Behavioural test, not just a source-shape assertion
- [x] Said plainly that no push has ever been sent

**REPORT VERIFIED.** Reviewer 12 (Booking and Scheduling) is next.
