package com.example.data.remote

/**
 * GAP-007 AC4: one row of "my reports", as the SERVER records it.
 *
 * WHY THIS IS NOT [com.example.data.db.ReportEntity]. The Room entity is a local cache with a
 * different shape and a different purpose; this is a read-only view of the document `fileReport`
 * wrote. They disagree on purpose:
 *
 *   - `ReportEntity.status` holds PENDING/REVIEWED/RESOLVED/DISMISSED; the server's vocabulary is
 *     OPEN/TRIAGING/ACTIONED/DISMISSED. Rendering a server row through the local enum would silently
 *     translate a real status into a word the server never used.
 *   - the server record has `priority`, `slaDueAt` and `outcome`, which the local entity does not;
 *     those are exactly what a person wants to see ("how urgent", "when should I hear back", "what
 *     did they decide").
 *   - a message report has NO local row at all (see [FirebaseService.streamMyReports]), so the local
 *     entity cannot represent it.
 *
 * @param subjectName the account the report is about, as the server recorded it at filing time. Not
 *   re-resolved from the profile: the name a report was filed against is part of the record, and if
 *   that account later renames itself the moderator's copy still says what it said.
 * @param category one of [ReportCategories.ALL]. Normalised on read, so a document written before a
 *   category existed cannot crash a list.
 * @param status one of OPEN, TRIAGING, ACTIONED, DISMISSED. Unknown values are passed through
 *   unchanged rather than coerced: a status this client does not recognise still means the server
 *   has said something, and showing it verbatim is more honest than showing "PENDING".
 * @param createdAt epoch millis, as `reports.ts` writes it. 0 when the document had none.
 * @param slaDueAt epoch millis by which an operator should first respond. 0 when absent.
 * @param outcome the operator's written decision, empty until one is recorded.
 * @param messageRef true when this report carries a message snapshot -- i.e. it is about something
 *   said inside a job, not about an account in general.
 */
data class ReportHistoryItem(
    val id: String,
    val subjectUid: String,
    val subjectName: String,
    val jobId: String,
    val category: String,
    val status: String,
    val priority: String,
    val details: String,
    val createdAt: Long,
    val slaDueAt: Long,
    val outcome: String,
    val messageRef: Boolean
) {
    /** True once an operator has closed the report, either way. */
    val isClosed: Boolean
        get() = status == ReportCategories.ACTIONED || status == ReportCategories.DISMISSED

    /**
     * True when the first-response deadline has passed and nobody has closed or picked it up.
     *
     * Deliberately still true for TRIAGING: "somebody is looking at it" and "it is answered" are
     * different promises, and the deadline is about the person hearing back.
     */
    fun isPastFirstResponseAt(now: Long): Boolean = !isClosed && slaDueAt in 1..now
}
