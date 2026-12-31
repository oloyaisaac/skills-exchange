# Notifications — the two halves that never met

AUDIT-R38. This document records what the notification system actually does, measured from source,
and what it does not. Every claim below names the file that decides it. Where a fact cannot be
established without a deployed project, it says so instead of asserting.

## 1. The shape of the system

There are two independent notification systems in this repository, and until R38 nothing compared
them:

| | Backend | Client |
|---|---|---|
| Written by | Cloud Functions (`functions/src/index.ts`) | `SkillsExchangeRepository` |
| Stored in | Firestore `notifications/{id}` | Room table `notifications` |
| Reaches the user by | FCM push (`sendUserPush`) | the in-app drawer |
| Field for the text | `message` | `body` (and a `title` the server never writes) |
| Field for read state | `read` | `isRead` |
| `createdAt` type | Firestore `Timestamp` (server writers use `serverTimestamp()`) | `Long` |

## 2. What was broken

### 2.1 Nothing reads the collection

`FirebaseService` contains no read of `notifications` — the only occurrence of the word in that file
is inside a comment about push tokens. The client's drawer renders Room rows written by the
client's own repository. Every server-written notification is therefore **written and never
fetched**: `sendUserPush` is the only path to a user, it is best-effort, one-shot, and leaves
nothing in the app afterwards.

The rules permit the read — `firestore.rules` allows a signed-in user to read rows whose `userId`
is their own uid — so this is a missing client capability, not a denied one.

**Status: not fixed in R38.** It needs a Firestore listener plus a copy into Room, which is a
data-flow change to the sign-out/sign-in lifetime and deserves its own change with its own tests.
It is recorded here so it is not mistaken for working.

### 2.2 The field names do not match

The server writes `message` and `read`; the entity declares `body` and `isRead`, and the drawer
renders `item.title`, which the server never writes at all. Copying a server document field-for-field
into `NotificationEntity` would show a blank row.

### 2.3 `createdAt` is a `Timestamp`, not the `Long` the client stores

Server notification writers store `admin.firestore.FieldValue.serverTimestamp()`, including writers
that assign it to a local `now` / `serverNow` first. The client's `createdAt` is a `Long` and its DAO
sorts by it, so a document read from the server must be converted before it can be stored; writing
the `Timestamp` object through would fail or sort as zero. `NotificationVocabulary.createdAtMillis`
is that conversion.

### 2.4 The vocabularies barely intersect — **fixed**

At the R38 review, the backend wrote eleven `type` values while `NotificationRouting` knew five
client-side values; the overlap was exactly one. Ten of those eleven server types therefore routed
to `NotificationTarget.NONE` — a tap that opened nothing.

Since then, provider-directory work added three server types. The current server vocabulary has
fifteen values:

```
ESCROW_LOCKED PAYOUT_RELEASED PAYOUT_PENDING WITHDRAWAL_PENDING REFUND_COMPLETED REFUND_PARTIAL
VERIFICATION_DECISION ACTIVATED SUSPENDED DISPUTE_RESOLVED DISPUTE_FILED SAFETY_REPORT
PUBLIC_PROVIDER_REQUEST PUBLIC_PROVIDER_REQUEST_UPDATE PUBLIC_PROVIDER_MESSAGE
```

The public-provider request and message types open `NotificationTarget.PROVIDER_INBOX`, which
loads the signed-in account's bounded requests and conversation inbox. `NotificationVocabulary`
declares the server and local sets; `scripts/check_notification_vocabulary.mjs` checks literal
writes and typed helper unions against that declaration, then requires every type to have a stated
routing destination or an explicit deliberate `NONE` decision.

### 2.5 One writer addresses a mailbox nobody owns

`fileReport` writes `userId: "safety_desk"` for a P0 report. That is not a uid: no device registers
a token for it and no screen reads `notifications` under it. The safety-desk sheet reads the
`reports` collection through the `getReportsQueue` callable instead, so the document is a second,
unread copy of a fact the operator already has. `docs/safety/SAFETY_DESK_RUNBOOK.md` §8 describes
the paging gap honestly; the unread Firestore row is not a page.

`NotificationVocabulary.isAddressed` treats it (and a blank uid) as not an addressee, so a client
that does start reading the collection does not render it as somebody's personal notification.

### 2.6 Two client-side writers address another account on a shared device

`respondToQuote` writes a `QUOTE_ACCEPTED` / `QUOTE_REJECTED` row with `userId = workerId` into the
**local** Room table — that is, the row appears in the client's own notification list addressed to
a different person. The Room `notifications` table has a foreign key to `user_profiles`, so the
insert only succeeds when that profile row happens to exist on this device.

This is the same class of defect as the F7 fix (`C2-2 Fix #3`) that made the drawer read only the
authenticated uid's rows: the *read* is scoped correctly, so these rows are invisible rather than
leaking. They are dead writes, not a disclosure.

**Status: fixed in R16.** The read is scoped correctly, so the rows were invisible rather than
leaking — but "invisible" was not the whole cost. `notifications.userId` is a foreign key to
`user_profiles(id)`, and a provider has no profile row on the resident's device (providers live in
`service_providers`; a `user_profiles` row exists only for an account that has signed in there). So
the insert did not merely store an unread row: it **violated the constraint**.

That made this a crash, not a dead write. `updateEscrowStatus` is not inside a transaction, and its
ViewModel caller is a bare `viewModelScope.launch` with no `try`, so the `SQLiteConstraintException`
propagated to the coroutine after the escrow transition had already been committed. Six sites were
addressed this way — the escrow pair, the quote response, the dispute-status update, and two in the
ViewModel (`fileDispute`'s "other party", and a job-status change).

`createNotification` now refuses to write a row this device cannot hold, returning whether it stored
one. That is also the only kind of row the drawer can display, so nothing renderable is lost: a
notification for another account is the server's job (`sendUserPush` plus the `notifications`
collection), not a local write pretending to deliver one.

`NotificationRecipientF16Test` drives the real database with foreign keys enforced: the undeliverable
call returns rather than throws, the raw DAO insert still throws (proving the guard is load-bearing
rather than decorative), the device's own account is still stored, and the drawer still reads only
its own rows. `check_notification_recipient.mjs` pins the shape of `createNotification`.

## 3. What R38 changed

- `NotificationVocabulary` declares both type sets, declares the server's field names, converts a
  Firestore `Timestamp` to the epoch milliseconds the client stores, and refuses a row that is not
  addressed to a real account.
- `NotificationRouting` maps every declared type to a stated destination, normalises case and
  padding, and can tell "unknown to this build" from "known, nowhere to go".
- `scripts/check_notification_vocabulary.mjs` compares the two vocabularies: a backend type the
  client has not declared fails, a declared type with no branch fails, and a type routed to `NONE`
  without being recorded as deliberately unrouted fails. `--selftest` proves each of those three
  can happen.
- `NotificationVocabularyTest` pins the behaviour, including that the two vocabularies overlap in
  exactly one value (the defect, in one assertion).

R38 deliberately does **not** derive display headings. The server writes a sentence in `message`
and no title; inventing headings in `util/` would put untranslated English where the copy guard
cannot count it. That belongs with the read path in §2.1, together with string resources.

## 3.1 A defect found while fixing the others — Kotlin comments nest

The KDoc in `NotificationVocabulary` documented the backend glob one has to compare against. That
glob contains the two characters that open a block comment, and Kotlin — unlike Java, C or JS —
**nests** block comments. The nested comment ran to the end of the file, so the compiler reported:

```
e: NotificationVocabulary.kt:148:1 Syntax error: Unclosed comment.
e: NotificationVocabulary.kt:56:32 Syntax error: Missing ' }'.
```

Neither line is where the problem is; the problem was a sentence on line 62. Reproducing it needed
a CI run, because this environment has no JDK and the job log is not downloadable from it.

The same latent defect was already in `MapsGroundingContractTest.kt:50`, whose KDoc spells out
`/* ... */`: the comment silently ends at that `*/`, swallowing the rest of the sentence. It has
never been noticed because nothing after it mattered.

`scripts/check_comment_nesting.mjs` now catches both directions — a comment that opens inside a
comment, and a file that ends inside one — with a quote-aware scan. `--selftest` proves it catches
both, and that it leaves `"image/*"`, a URL containing `/*`, a raw string holding both delimiters,
and a doc line that merely describes a comment alone. That last control is the one that matters:
the obvious implementation of this guard reports five innocent files.

## 4. Delivery channels, stated plainly

| Channel | Implemented | Verified |
|---|---|---|
| FCM push, per-device token | yes — `registerPushToken`, `deviceTokensFor`, `sendUserPush` with stale-token pruning | callable and payload exercised by `PushRegistrationTest`; **no real send** (no provider account) |
| FCM push, `user_{uid}` topic | yes — fallback when no token is registered | same |
| District broadcast topic | yes — `districtDispatchTopic`, sent by the on-job trigger | same |
| In-app drawer | yes — Room only | `NotificationRoutingTest`, `NotificationVocabularyTest` |
| Server → in-app drawer | **no** — see §2.1 | — |

## 5. What is not verified

- No FCM send has ever run: there is no provider account in this environment. Every push claim
  above is a code-path claim.
- No Firestore read of `notifications` by the app exists to verify.
- `POST_NOTIFICATIONS` is declared and requested (`PermissionRationaleDialog`), and
  `SystemNotificationHelper.hasNotificationPermission` gates the local test notification. The FCM
  service does **not** check it before calling `notify` — a notification posted without the
  runtime grant is dropped by the platform silently on API 33+. Not a crash, but it means "we sent
  it" and "the user saw it" are different facts on Android 13+.
- The manifest declares no `com.google.firebase.messaging.default_notification_channel_id` and no
  `default_notification_icon`. Every `admin.messaging()` call in `functions/src` passes a
  `notification:` payload (`index.ts:2076, 4118, 4148`) and none passes data only (4118 and 4148
  pass no `data` at all; 2076 passes both). A notification-mode message is drawn by the FCM SDK
  itself when the app is backgrounded, so `onMessageReceived` is not called then, and the channel
  it lands in is FCM's fallback channel rather than one of the app's three named channels
  (`channel_job_alerts`, `channel_escrow_momo`, `channel_resident_chat`). Those three are created
  and used only by `SystemNotificationHelper`, which the single "Trigger Test OS Notification"
  button in the drawer calls.
  **Not verified:** no push has been sent (no provider account), so this is a reading of the
  manifest and the payload shape, not an observation.
