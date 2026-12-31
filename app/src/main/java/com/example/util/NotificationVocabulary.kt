package com.example.util

/**
 * AUDIT-R38 (Notifications): the two halves of the notification system do not agree, and neither
 * half can see the other.
 *
 * The server writes notifications into Firestore `notifications/{id}`. The client reads them from
 * the Room table of the same name. Between those two facts sit five separate breaks, each of which
 * is invisible from the side that would notice it:
 *
 *  1. **Nothing reads the collection.** `FirebaseService` has no read of `notifications` at all —
 *     its only mention of the word is a comment. Every server-written notification is therefore
 *     written and never fetched: `sendUserPush` is the only path that reaches a user, and it is
 *     best-effort, one-shot and shows nothing in the app afterwards.
 *
 *  2. **The field names differ.** The server writes `message` and `read`. The client entity
 *     declares `body` and `isRead`, and the drawer renders `item.title`, which the server never
 *     writes at all. A document copied field-for-field into [com.example.data.db.NotificationEntity]
 *     would lose its text and show a blank row.
 *
 *  3. **`createdAt` is a Firestore `Timestamp`, not the `Long` the client stores.** Server
 *     notification writers use `FieldValue.serverTimestamp()`. The client entity's `createdAt` is a
 *     `Long` and its DAO sorts by it, so a document read from the server cannot be stored without a
 *     conversion; storing the `Timestamp` object itself would fail or sort as zero.
 *
 *  4. **The vocabularies barely intersect.** The server now writes fifteen types, including public
 *     provider request, request-update and contact-message notifications. The original router knew
 *     only the client-side types and left most server types at [NotificationTarget.NONE]. The
 *     current [NotificationRouting] explicitly maps the server's public-provider activity to the
 *     caller-scoped provider inbox; `scripts/check_notification_vocabulary.mjs` keeps that contract
 *     synchronized with the backend literals and typed helper unions.
 *
 *  5. **One writer addresses a mailbox nobody owns.** `SAFETY_REPORT` and the P0 page are written
 *     to `userId: "safety_desk"`, which is not a uid, has no device token and no client that reads
 *     it. The safety-desk sheet reads the `reports` collection through a callable instead, so the
 *     document is a second, unread copy of a fact the operator already has.
 *
 * This object does not fix all five. It fixes the ones that are decidable from source alone and
 * makes the rest loud rather than silent:
 *
 *  * it is the **one** place that maps a server-written type onto a client [NotificationTarget],
 *    so [NotificationRouting] cannot silently fall behind a new backend type again;
 *  * it converts the server's Firestore `Timestamp` to the epoch milliseconds the client sorts
 *    and renders;
 *  * it rejects a row that is not addressed to a real account.
 *
 * It deliberately does NOT invent display text. The server writes a sentence in `message` and no
 * title; deriving a heading here would put untranslated English in a `util/` file where the copy
 * guard (`scripts/check_ui_copy.mjs`, which scans `com/example/ui`) cannot count it. The heading
 * belongs with the read path and the string resources — see `docs/qa/NOTIFICATIONS.md` §2.1.
 *
 * Everything here is pure, so it is testable without an Android runtime, a Firestore emulator or a
 * deployed function.
 */
object NotificationVocabulary {

    /**
     * Every `type` the Cloud Functions write into `notifications/{id}`.
     *
     * Kept as an explicit list rather than discovered at runtime: the point of the list is that
     * `scripts/check_notification_vocabulary.mjs` can compare it against the TypeScript sources under
     * `functions/src` and fail when the backend starts writing a type this client has never heard
     * of. Written without a glob on purpose: Kotlin block comments NEST, and a glob of the form
     * "src, then a double asterisk, then .ts" contains the two characters that OPEN a comment.
     * A type that is only present in the backend is a notification that renders as a blank,
     * unroutable row.
     */
    val SERVER_TYPES: Set<String> = setOf(
        "ESCROW_LOCKED",
        "PAYOUT_RELEASED",
        "PAYOUT_PENDING",
        "WITHDRAWAL_PENDING",
        "REFUND_COMPLETED",
        "REFUND_PARTIAL",
        "VERIFICATION_DECISION",
        "ACTIVATED",
        "SUSPENDED",
        "DISPUTE_RESOLVED",
        // REM-027: written by the `fileDispute` callable. A respondent who is never told a dispute
        // was filed against them cannot answer it before the deadline, and the deadline is what
        // stops a resident freezing a worker's payment indefinitely.
        "DISPUTE_FILED",
        "SAFETY_REPORT",
        "PUBLIC_PROVIDER_REQUEST",
        "PUBLIC_PROVIDER_REQUEST_UPDATE",
        "PUBLIC_PROVIDER_MESSAGE"
    )

    /** Types the **client's own repository** writes locally (into Room only). */
    val LOCAL_TYPES: Set<String> = setOf(
        "VERIFICATION_DECISION",
        "PAYMENT_STATUS",
        "NEW_QUOTE",
        "QUOTE_ACCEPTED",
        "QUOTE_REJECTED",
        "TRAINING_REQUIREMENT",
        "SOS_EVENT",
        "DISPUTE_UPDATE"
    )

    /** Every type either side can produce. Used to decide whether a row can be routed at all. */
    val ALL_TYPES: Set<String> = SERVER_TYPES + LOCAL_TYPES

    /**
     * A mailbox that is not an account.
     *
     * `safety_desk` is written by `fileReport` as though it were a uid. It is not: no device
     * registers a token for it and no screen reads `notifications` under it. Treated as a
     * non-addressee here so a client that ever does read the collection does not render it as
     * somebody's personal notification.
     */
    const val SAFETY_DESK_MAILBOX = "safety_desk"

    /** The recipient field the server writes. */
    const val FIELD_USER_ID = "userId"

    /** The server's body field. The client entity calls the same value `body`. */
    const val FIELD_SERVER_MESSAGE = "message"

    /** The server's read flag. The client entity calls the same value `isRead`. */
    const val FIELD_SERVER_READ = "read"

    /** The only delivery surface this platform actually has. */
    const val DELIVERY_CHANNEL_PUSH = "FCM"
    const val DELIVERY_CHANNEL_IN_APP = "IN_APP"

    /**
     * Whether a stored row is addressed to a real account.
     *
     * A blank `userId` is not an addressee either: two server writers pass through a value that can
     * be absent (`job.postedByUid || ""` and `disputeData?.reportedBy`), which would otherwise
     * produce an unaddressed row that no user query can ever match.
     */
    fun isAddressed(rowUserId: String?): Boolean {
        val id = rowUserId?.trim().orEmpty()
        return id.isNotEmpty() && id != SAFETY_DESK_MAILBOX
    }

    /**
     * A stored time reduced to the epoch milliseconds the client stores, sorts and renders
     * ("3m ago").
     *
     * The backend writes a Firestore `Timestamp` (`FieldValue.serverTimestamp()`), and the client's
     * `createdAt` is a `Long`. This is the one conversion between them. `null` means "no usable time",
     * which the caller renders as the row's arrival order rather than inventing a date.
     */
    fun createdAtMillis(epochMillis: Long?): Long? = epochMillis?.takeIf { it > 0 }

    /** The same, from a `Timestamp`-shaped value already reduced to (seconds, nanos). */
    fun createdAtMillis(seconds: Long?, nanos: Int?): Long? {
        val s = seconds ?: return null
        if (s <= 0) return null
        return s * 1000L + (nanos?.div(1_000_000)?.toLong() ?: 0L)
    }
}
