package com.example.util

import java.util.UUID

/**
 * Ids for rows this device creates locally.
 *
 * Every insert in this app uses `OnConflictStrategy.REPLACE` (or IGNORE-then-UPDATE for quotes), and
 * the primary key is the identity of the row. A millisecond-only id therefore does not raise a
 * duplicate-key error — it makes two rows the same row, and the second write silently replaces the
 * first. That is how a status-audit entry, a rating, an endorsement, a report or a queued action can
 * disappear without any log line: two writes in one millisecond is an ordinary case (a retry, a
 * drain loop, a double tap), not a stress case.
 *
 * The shape is `<prefix>_<epochMillis>_<uuid>`:
 *  - the prefix keeps the kind readable and matches what the app already writes;
 *  - the fixed-width millisecond stamp keeps ids sortable in time, which chat relies on because it
 *    is read `ORDER BY id ASC` (`ChatMessageDao`);
 *  - the random suffix makes the whole id unique, which REPLACE requires.
 *
 * A bare UUID satisfies uniqueness but destroys transcript order; a bare millisecond satisfies order
 * but loses rows. Use this instead of either. These ids are opaque: nothing parses them back apart
 * from tests that assert the prefix/stamp shape.
 */
object LocalIds {

    private const val CHAT_PREFIX = "msg"

    /** A chat message id: time-ordered first, unique second. */
    fun chatMessage(): String = of(CHAT_PREFIX)

    /**
     * Any other local row id.
     *
     * @param prefix short kind marker, e.g. `"audit"`, `"rating"`, `"action"`.
     */
    fun of(prefix: String): String =
        "${prefix}_${System.currentTimeMillis()}_" + UUID.randomUUID().toString()
}
