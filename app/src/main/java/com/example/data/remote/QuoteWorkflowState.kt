package com.example.data.remote

import com.example.data.db.JobPostEntity
import com.example.data.db.JobQuoteEntity

/** Connected read state. A failed/loading read is never an authoritative empty quote list. */
data class QuoteWorkflowState(
    val quotes: List<JobQuoteEntity> = emptyList(),
    val jobs: List<Map<String, Any?>> = emptyList(),
    val confirmed: Boolean = false,
    val message: String? = null
)

/** Strict callable decoding; malformed responses do not become a local success. */
object QuoteWorkflowDecoder {
    fun row(raw: Any?): Map<String, Any?> {
        val map = raw as? Map<*, *> ?: error("Invalid server quote state")
        require(map.keys.all { it is String })
        return map.entries.associate { (key, value) -> key as String to value }
    }
    private fun Map<String, Any?>.text(key: String): String = this[key] as? String ?: error("Missing server field: $key")
    private fun Map<String, Any?>.number(key: String): Double = (this[key] as? Number)?.toDouble()?.takeIf { it.isFinite() }
        ?: error("Invalid server field: $key")
    private fun Map<String, Any?>.integer(key: String): Long {
        val value = number(key)
        require(value >= 0 && value <= 9_007_199_254_740_991.0 && value % 1.0 == 0.0)
        return value.toLong()
    }
    fun quote(raw: Any?): JobQuoteEntity {
        val map = row(raw)
        // Legacy direct-write proposals remain visible but are never locally upgraded to acceptability.
        val status = if (map["workflowVersion"] == "server-quote-v1") map.text("status") else "AMOUNT_REVIEW_REQUIRED"
        return JobQuoteEntity(map.text("id"), map.text("jobId"), map.text("workerId"), map.text("workerName"),
            map.number("proposedRate"), map.number("proposedHours"), map.integer("totalQuoteMinor"),
            map["notes"] as? String ?: "", status, map.integer("submittedAt"),
            if (map["respondedAt"] == null) 0 else map.integer("respondedAt"))
    }
    fun read(raw: Any?): QuoteWorkflowState {
        val map = row(raw)
        require(map["success"] == true)
        val quotes = map["quotes"] as? List<*> ?: error("Missing server quotes")
        val jobs = map["jobs"] as? List<*> ?: error("Missing server jobs")
        val jobRows = jobs.map(::row)
        jobRows.forEach { job(it, null) } // validate the entire response; no silent partial overlay
        return QuoteWorkflowState(quotes.map(::quote), jobRows, confirmed = true)
    }
    fun decision(raw: Any?): Pair<JobQuoteEntity, Map<String, Any?>> {
        val map = row(raw)
        require(map["success"] == true)
        val receipt = row(map["quote"])
        require(receipt["workflowVersion"] == "server-quote-v1")
        val decodedQuote = quote(receipt)
        val decodedJob = row(map["job"])
        require(decodedJob["id"] == decodedQuote.jobId)
        require(decodedQuote.status in setOf("PENDING", "ACCEPTED", "REJECTED"))
        return decodedQuote to decodedJob
    }

    /** Only for a GLOBAL read: confirmed absence withdraws a cached worker assignment, not a local posting. */
    fun mergeParticipantJobs(cached: List<JobPostEntity>, state: QuoteWorkflowState, viewerUid: String): List<JobPostEntity> {
        require(viewerUid.isNotBlank())
        val remoteIds = state.jobs.map { it.text("id") }.toSet()
        val merged = cached.filterNot { local ->
            state.confirmed && local.assignedProviderUid == viewerUid && local.postedByUid != viewerUid && local.id !in remoteIds
        }.associateBy { it.id }.toMutableMap()
        state.jobs.forEach { remote ->
            val id = remote.text("id")
            val local = merged[id]?.takeIf { it.postedByUid == remote["postedByUid"] }
            merged[id] = job(remote, local)
        }
        return merged.values.toList()
    }

    private fun Map<String, Any?>.numberOrZero(key: String): Double = if (this[key] == null) 0.0 else number(key)

    private fun Map<String, Any?>.optionalBoolean(key: String): Boolean =
        if (!containsKey(key)) false else this[key] as? Boolean ?: error("Invalid server field: $key")

    /** Read-only overlay: never mirror these server-owned price/identity fields back to Firestore. */
    fun job(raw: Map<String, Any?>, cached: JobPostEntity?): JobPostEntity {
        val id = raw.text("id")
        // Pre-acceptance jobs mirrored by older APKs omit these inputs. Do not invent a price
        // from their combined budget. A committed server snapshot, however, must be complete.
        if (raw["pricingSnapshotVersion"] != null) {
            listOf("laborTotal", "materialsSubtotal", "customerTotalUgx", "workerNetEarningsUgx").forEach { raw.number(it) }
        }
        val base = cached ?: JobPostEntity(
            id = id, title = raw.text("title"), category = raw.text("category"),
            description = raw["description"] as? String ?: "", postedByUid = raw.text("postedByUid"),
            postedByResident = raw["postedByResident"] as? String ?: "Customer", district = raw["district"] as? String ?: "",
            budget = raw.number("budget"), urgency = raw["urgency"] as? String ?: "",
            status = raw.text("status"), assignedProviderId = null, assignedProviderName = null,
            createdTimestamp = raw.integer("createdTimestamp"), estimatedHours = raw.numberOrZero("estimatedHours"),
            materialsCost = raw.numberOrZero("materialsCost"), safetyFee = 0.0,
            laborTotal = raw.numberOrZero("laborTotal"), materialsSubtotal = raw.numberOrZero("materialsSubtotal"),
            platformFee = 0.0, grandTotal = raw.number("grandTotal"), doorstepPin = ""
        )
        require(base.id == id && base.postedByUid == raw.text("postedByUid"))
        return base.copy(
            title = raw.text("title"), category = raw.text("category"),
            description = raw["description"] as? String ?: "",
            postedByResident = raw["postedByResident"] as? String ?: "Customer",
            district = raw["district"] as? String ?: "", urgency = raw["urgency"] as? String ?: "",
            createdTimestamp = raw.integer("createdTimestamp"),
            estimatedHours = raw.numberOrZero("estimatedHours"), materialsCost = raw.numberOrZero("materialsCost"),
            // Missing legacy verification is not evidence of arrival. Never retain another assignment's flag.
            isDoorstepVerified = raw.optionalBoolean("isDoorstepVerified"),
            status = if (raw.text("status") == "QUOTE_ACCEPTED") "WORKER_SELECTED" else raw.text("status"), assignedProviderUid = raw["assignedProviderUid"] as? String,
            // Catalog FK is display-only and is not assumed to equal the Auth UID.
            assignedProviderId = base.assignedProviderId.takeIf { base.assignedProviderUid == raw["assignedProviderUid"] },
            assignedProviderName = raw["assignedProviderName"] as? String,
            laborHours = raw.numberOrZero("laborHours"), laborRate = raw.numberOrZero("laborRate"),
            laborTotal = raw.numberOrZero("laborTotal"), materialsSubtotal = raw.numberOrZero("materialsSubtotal"),
            platformFee = raw.numberOrZero("platformFee"), grandTotal = raw.number("grandTotal"),
            budget = raw.number("budget"), escrowStatus = raw.text("escrowStatus")
        )
    }
}
