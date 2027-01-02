# REVIEWER 15 — Messaging and Communication

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `17b9bc8`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** how the app tells a user something happened — in-app notifications, the unread badge,
system notifications, the chat surface, and SMS.

---

## 0. Why this report exists at all

This area was marked `REPORT VERIFIED` and the index pointed at **`audit/REVIEWER_11.md`** — a
job-lifecycle and status-management report. I checked: it contains **zero** mentions of
notification, push, FCM, SMS, inbox, unread or delivery.

So area 15 had never been reviewed. The row was verified by association with work that did not
cover it. `check_review_progress` cannot catch this — the row said what it was supposed to say, and
the file it named existed. Only opening the file finds it. That is worth stating plainly because it
is the same class of defect this whole series has been chasing: **a document asserting something it
has no evidence for.**

Two defects, both found within minutes of actually looking.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/ui/components/NotificationDrawer.kt` | the in-app notification list |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt` | the click handler and badge wiring |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | read state, unread count |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | the read primitives |
| `app/src/main/java/com/example/data/db/Daos.kt` | the notification queries |
| `app/src/main/java/com/example/data/db/Entities.kt` | `NotificationEntity`, `ChatMessageEntity` |
| `app/src/main/java/com/example/data/remote/SkillsExchangeMessagingService.kt` | FCM receipt |
| `app/src/main/java/com/example/ui/components/ChatOverlay.kt` | the chat surface |
| `functions/src/index.ts` | server-side sends |

---

## 2. F-15.1 — opening one notification cleared every badge (MEDIUM)

The drawer had no per-row read path. Its click handler was:

```kotlin
fun handleNotificationClick(notification: NotificationEntity) {
    viewModel.markAllNotificationsRead()
    ...
}
```

Tapping a single *"your quote was accepted"* marked **every other unread message read** — including
ones the user had never opened.

The unread badge is the only signal this app gives that a message arrived. Consuming it silently is
how a user misses a message and is never told there was one. And it is not recoverable: `isRead` is
a one-way flag with no "unread" affordance anywhere in the drawer, so the information is gone, not
merely hidden.

The correct primitive existed the whole time:

```kotlin
suspend fun markNotificationRead(notificationId: String)   // SkillsExchangeRepository
```

It had **zero callers**. That is the shape of a latent fix — the right function, written, tested by
nothing, wired to nothing. The click handler now calls it.

### The fix

- `ViewModel.markNotificationRead(notificationId)` resolves the authenticated uid and marks the row
  read **only if `it.userId == userId`**, so a notification id from another account cannot be
  flipped on this device.
- `handleNotificationClick` calls it instead of the mark-all.
- `markAllNotificationsRead()` remains, still uid-scoped, still correct — it simply is no longer the
  only path.

## 3. F-15.2 — a developer's test button shipped to users (LOW-MEDIUM)

`NotificationDrawer` rendered, for every user with notification permission:

> **Trigger Test OS Notification**

which posts through the real system-notification channel:

> 🛠️ New Job Posted Nearby
> Plumbing repair request in Sunnyside with UGX 150,000 budget in Escrow.

For a resident in Mbale that is a **fabricated job alert about a district they are not in**, and
nothing distinguishes it from a true one. It even carries a "View Job" action that resolves to
nothing.

It is genuinely useful for verifying that channels, sound and the badge work, so it is kept — behind
`BuildConfig.DEBUG`, in debug builds only.

---

## 4. What is genuinely correct here

- **The unread count is derived, never stored.** `COUNT(*) … WHERE userId = :userId AND isRead = 0`
  is a query, not a counter column. A stored counter drifts the first time a write path forgets to
  update it; this cannot.
- **Read state is per-user scoped at the DAO.** Both `markAsRead` variants take `userId`, so a
  guessed id cannot cross accounts at the storage layer either — the ViewModel check is defence in
  depth, not the only barrier.
- **`NotificationEntity.userId` is a foreign key.** Area 16 fixed the crash this caused; the schema
  now refuses a notification for an account this device does not hold, which is also the only kind
  the drawer could display.
- **Chat authorship is identity-based, not display-based.** `ChatMessageEntity.senderId` is the
  authenticated uid and is explicitly documented as never comparable to `senderName` or a phone
  number. System rows carry `null` and are documented as never meaning "mine".
- **FCM token lifecycle is handled.** `clearMyPushTokens` runs before the session ends, so a token is
  not left registered and delivering another person's notifications to this device.
- **Server-side sends are real.** SMS via `sendSmsAlert` and FCM via `admin.messaging()`, with the
  SMS leg recording `delivered`/`recipients` on the record rather than implying success.

## 5. Recorded, not fixed

- **There is no way to mark a notification unread again**, and no way to delete one. The drawer is
  append-and-burn. Defensible for a job marketplace, but it is what makes §2 unrecoverable rather
  than merely annoying, so it is worth a product decision.
- **The drawer's test affordance is still a hardcoded Sunnyside job** even in debug. Harmless, but if
  it is ever produced for a demo it should read from the real seeded data.
- **Chat has no message-level read receipts.** Out of scope and a substantial feature.

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| Area 15 was never reviewed | `REVIEWER_11.md` contains 0 messaging terms; the index pointed there |
| One tap cleared everything | `handleNotificationClick` → `markAllNotificationsRead()` |
| The per-row primitive was unused | `markNotificationRead` had no caller outside its own definition |
| The test button shipped | rendered under `if (hasSystemPermission)` with no debug gate |
| The unread count is derived | `COUNT(*) … isRead = 0`, one query, no counter column |
| Both fixes are pinned | `check_notification_read_state` → 4 problems on `origin/main`, 0 on the fix |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined listed
- [x] Established that the prior "verification" was empty rather than trusting the index
- [x] Traced read state from the query through the handler to the badge
- [x] Every test assertion checked against the real sources; one was reading the wrong SQL query
- [x] Guard proven to fail on the old code for the stated reasons

**REPORT VERIFIED.**
