package com.example.data.repository

import com.example.data.db.JobQuoteEntity

/** Immutable snapshot of the quote terms shown when the local user presses Accept. */
data class QuoteApproval(
    val quoteId: String,
    val jobId: String,
    val workerId: String,
    val workerName: String,
    val rate: Double,
    val hours: Double,
    val totalMinor: Long,
    val notes: String,
    val submittedAt: Long
) {
    companion object {
        fun from(quote: JobQuoteEntity) = QuoteApproval(
            quote.id, quote.jobId, quote.workerId, quote.workerName, quote.proposedRate,
            quote.proposedHours, quote.totalQuoteMinor, quote.notes, quote.submittedAt
        )
    }
}
