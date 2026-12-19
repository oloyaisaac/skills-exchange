package com.example.data.repository

import com.example.data.db.JobQuoteEntity

/** Immutable display snapshot; a null total preserves unavailable legacy money and cannot be accepted. */
data class QuoteApproval(
    val quoteId: String,
    val jobId: String,
    val workerId: String,
    val workerName: String,
    val rateMinor: Long?,
    val hours: Double,
    val totalMinor: Long?,
    val notes: String,
    val submittedAt: Long
) {
    companion object {
        fun from(quote: JobQuoteEntity) = QuoteApproval(
            quote.id, quote.jobId, quote.workerId, quote.workerName, quote.proposedRateMinor,
            quote.proposedHours, quote.totalQuoteMinor, quote.notes, quote.submittedAt
        )
    }
}
