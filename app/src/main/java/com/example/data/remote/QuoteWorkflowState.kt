package com.example.data.remote

import com.example.data.db.JobPostEntity
import com.example.data.db.JobQuoteEntity
import com.example.util.Money
import com.example.util.QuoteMoney

/** Bounded, server-confirmed quote readback. A failed read never masquerades as an empty result. */
data class QuoteWorkflowState(
    val jobs: List<Map<String, Any?>> = emptyList(),
    val quotes: List<JobQuoteEntity> = emptyList(),
    val confirmed: Boolean = false,
    val message: String? = null
)

/** Strict decoder for the server quote contract and its legacy major-unit money fields. */
object QuoteWorkflowDecoder {
    private const val CURRENT_WORKFLOW_VERSION = "server-quote-v1"
    private const val WORKER_DEDUCTED_POLICY = "worker-deducted-v1"

    /** The decision response contains a quote plus the server's job projection. */
    fun decision(raw: Any?): Pair<JobQuoteEntity, Map<String, Any?>> {
        val root = raw.asStringMapOrThrow("quote decision response")
        if (root["success"] != true) throw IllegalArgumentException("Quote decision was not confirmed")
        val quoteMap = root["quote"].asStringMapOrThrow("quote decision quote")
        val jobMap = root["job"].asStringMapOrThrow("quote decision job")
        val quote = quote(quoteMap)
        val job = job(jobMap, cached = null)
        if (quote.status == "AMOUNT_REVIEW_REQUIRED") {
            throw IllegalArgumentException("Legacy quote terms cannot be used for a decision")
        }
        if (job.id != quote.jobId) throw IllegalArgumentException("Quote and job do not match")
        return quote to jobMap
    }

    /** Decodes a quote for display. Legacy or unrepresentable rates are marked for review. */
    fun quote(raw: Any?): JobQuoteEntity {
        val map = raw.asStringMapOrThrow("quote")
        val id = map.requiredString("id")
        val jobId = map.requiredString("jobId")
        val workerId = map.requiredString("workerId")
        val workerName = map.requiredString("workerName")
        val hours = map.requiredFinitePositiveDouble("proposedHours")
        val totalMinor = map["totalQuoteMinor"].asLongOrNull()
            ?.takeIf { it in 1L..MAX_SAFE_MINOR && it % Money.MINOR_UNITS_PER_UNIT == 0L }
            ?: throw IllegalArgumentException("Quote total is invalid or outside the supported range")
        val rateMinor = map["proposedRate"]?.let(::majorNumberToMinorOrNull)
            ?.takeIf { it in 1L..MAX_SAFE_MINOR }
        val workflowVersion = map["workflowVersion"] as? String
        val serverStatus = map["status"] as? String
            ?: throw IllegalArgumentException("Quote status is missing")
        val needsReview = workflowVersion != CURRENT_WORKFLOW_VERSION || rateMinor == null ||
            !QuoteMoney.isUsable(totalMinor, rateMinor, hours)
        val notes = map["notes"] as? String ?: throw IllegalArgumentException("Quote notes are invalid")

        return JobQuoteEntity(
            id = id,
            jobId = jobId,
            workerId = workerId,
            workerName = workerName,
            proposedRateMinor = rateMinor,
            proposedHours = hours,
            totalQuoteMinor = totalMinor,
            notes = notes,
            status = if (needsReview) "AMOUNT_REVIEW_REQUIRED" else serverStatus,
            submittedAt = map["submittedAt"].asLongOrNull()
                ?: throw IllegalArgumentException("Quote submission time is invalid"),
            respondedAt = map["respondedAt"].asLongOrNull() ?: 0L
        )
    }

    /**
     * Validates one server job projection and maps its legacy major-unit money numbers to exact
     * integer minor units. Omitted fields may reuse the current Room value; explicit NULL remains
     * NULL. A pricing snapshot with missing core values is rejected rather than filled with zero.
     */
    fun job(raw: Any?, cached: JobPostEntity?): JobPostEntity {
        val map = raw.asStringMapOrThrow("job")
        val id = map.requiredString("id")
        val title = map.optionalString("title", cached?.title).orEmpty()
        val category = map.optionalString("category", cached?.category).orEmpty()
        val description = map.optionalString("description", cached?.description).orEmpty()
        val statusRaw = map.optionalString("status", cached?.status).orEmpty()
        if (title.isBlank() || statusRaw.isBlank()) throw IllegalArgumentException("Job projection is incomplete")

        val pricingVersion = map.optionalString("pricingSnapshotVersion", cached?.let { null })
        val money = linkedMapOf(
            "budget" to map.moneyMinor("budget", cached?.budgetMinor),
            "materialsCost" to map.moneyMinor("materialsCost", cached?.materialsCostMinor),
            "safetyFee" to map.moneyMinor("safetyFee", cached?.safetyFeeMinor),
            "laborRate" to map.moneyMinor("laborRate", cached?.laborRateMinor),
            "laborTotal" to map.moneyMinor("laborTotal", cached?.laborTotalMinor),
            "materialsSubtotal" to map.moneyMinor("materialsSubtotal", cached?.materialsSubtotalMinor),
            "platformFee" to map.moneyMinor("platformFee", cached?.platformFeeMinor),
            "grandTotal" to map.moneyMinor("grandTotal", cached?.grandTotalMinor),
            "emergencyAddonAmount" to map.moneyMinor("emergencyAddonAmount", cached?.emergencyAddonAmountMinor),
            "materialAdvanceAmount" to map.moneyMinor("materialAdvanceAmount", cached?.materialAdvanceAmountMinor),
            "calloutFee" to map.moneyMinor("calloutFee", cached?.calloutFeeMinor),
            "recurringNegotiatedRate" to map.moneyMinor("recurringNegotiatedRate", cached?.recurringNegotiatedRateMinor)
        )
        if (pricingVersion == WORKER_DEDUCTED_POLICY &&
            listOf("grandTotal", "laborTotal", "materialsSubtotal").any { key ->
                !map.containsKey(key) || map[key] == null || money[key] == null
            }) {
            throw IllegalArgumentException("Committed pricing snapshot is incomplete")
        }
        val platformFeeMinor = when {
            map.containsKey("platformFee") -> money["platformFee"]
            pricingVersion == WORKER_DEDUCTED_POLICY -> 0L // Customer fee is zero under this snapshot policy.
            else -> cached?.platformFeeMinor
        }

        val verified = if (map.containsKey("isDoorstepVerified")) {
            map["isDoorstepVerified"] as? Boolean
                ?: throw IllegalArgumentException("Arrival verification is not a server boolean")
        } else false
        val remoteStatus = when (statusRaw) {
            "QUOTE_ACCEPTED" -> "WORKER_SELECTED"
            else -> statusRaw
        }

        return JobPostEntity(
            id = id,
            title = title,
            latitude = map.optionalDouble("latitude", cached?.latitude),
            longitude = map.optionalDouble("longitude", cached?.longitude),
            streetAddress = map.optionalString("streetAddress", cached?.streetAddress).orEmpty(),
            apartmentSuite = map.optionalString("apartmentSuite", cached?.apartmentSuite).orEmpty(),
            landmarkDirections = map.optionalString("landmarkDirections", cached?.landmarkDirections).orEmpty(),
            photos = map.optionalStringList("photos", cached?.photos ?: emptyList()),
            scheduledAt = map.optionalLong("scheduledAt", cached?.scheduledAt ?: 0L),
            category = category,
            description = description,
            postedByUid = map.optionalString("postedByUid", cached?.postedByUid),
            postedByResident = map.optionalString("postedByResident", cached?.postedByResident).orEmpty(),
            district = map.optionalString("district", cached?.district).orEmpty(),
            budgetMinor = money["budget"],
            urgency = map.optionalString("urgency", cached?.urgency).orEmpty(),
            status = remoteStatus,
            assignedProviderId = map.optionalString("assignedProviderId", null),
            assignedProviderName = map.optionalString("assignedProviderName", cached?.assignedProviderName),
            assignedProviderUid = map.optionalString("assignedProviderUid", null)?.takeIf { it.isNotBlank() },
            workerLatitude = map.optionalDouble("workerLatitude", cached?.workerLatitude),
            workerLongitude = map.optionalDouble("workerLongitude", cached?.workerLongitude),
            workerLocationUpdatedAt = map.optionalLong("workerLocationUpdatedAt", cached?.workerLocationUpdatedAt ?: 0L),
            createdTimestamp = map.optionalLong("createdTimestamp", cached?.createdTimestamp ?: 0L),
            estimatedHours = map.optionalDouble("estimatedHours", cached?.estimatedHours ?: 0.0) ?: 0.0,
            materialsCostMinor = money["materialsCost"],
            safetyFeeMinor = money["safetyFee"],
            materialsProvidedBy = map.optionalString("materialsProvidedBy", cached?.materialsProvidedBy).orEmpty(),
            laborHours = map.optionalDouble("laborHours", cached?.laborHours ?: 2.0) ?: 2.0,
            laborRateMinor = money["laborRate"],
            laborTotalMinor = money["laborTotal"],
            materialsSubtotalMinor = money["materialsSubtotal"],
            platformFeeMinor = platformFeeMinor,
            grandTotalMinor = money["grandTotal"],
            materialReceiptsCsv = map.optionalString("materialReceiptsCsv", cached?.materialReceiptsCsv).orEmpty(),
            beforePhotoUrl = map.optionalString("beforePhotoUrl", cached?.beforePhotoUrl),
            afterPhotoUrl = map.optionalString("afterPhotoUrl", cached?.afterPhotoUrl),
            emergencyAddonRequested = map.optionalBoolean("emergencyAddonRequested", cached?.emergencyAddonRequested ?: false),
            emergencyAddonAmountMinor = money["emergencyAddonAmount"],
            emergencyAddonReason = map.optionalString("emergencyAddonReason", cached?.emergencyAddonReason).orEmpty(),
            emergencyAddonReceiptUrl = map.optionalString("emergencyAddonReceiptUrl", cached?.emergencyAddonReceiptUrl).orEmpty(),
            emergencyAddonStatus = map.optionalString("emergencyAddonStatus", cached?.emergencyAddonStatus).orEmpty(),
            paymentChannel = map.optionalString("paymentChannel", cached?.paymentChannel).orEmpty(),
            momoPhoneNumber = map.optionalString("momoPhoneNumber", cached?.momoPhoneNumber).orEmpty(),
            escrowStatus = map.optionalString("escrowStatus", cached?.escrowStatus ?: "QUOTE_PENDING").orEmpty(),
            // The server projection never returns this secret; never hydrate it from a shared response.
            doorstepPin = "",
            isDoorstepVerified = verified,
            materialAdvanceRequested = map.optionalBoolean("materialAdvanceRequested", cached?.materialAdvanceRequested ?: false),
            materialAdvanceAmountMinor = money["materialAdvanceAmount"],
            materialAdvanceReceiptUrl = map.optionalString("materialAdvanceReceiptUrl", cached?.materialAdvanceReceiptUrl).orEmpty(),
            materialAdvanceStatus = map.optionalString("materialAdvanceStatus", cached?.materialAdvanceStatus).orEmpty(),
            isSosTriggered = map.optionalBoolean("isSosTriggered", cached?.isSosTriggered ?: false),
            calloutFeeMinor = money["calloutFee"],
            jobType = map.optionalString("jobType", cached?.jobType).orEmpty(),
            recurringSchedule = map.optionalString("recurringSchedule", cached?.recurringSchedule).orEmpty(),
            recurringStartDate = map.optionalString("recurringStartDate", cached?.recurringStartDate).orEmpty(),
            recurringContractProposal = map.optionalString("recurringContractProposal", cached?.recurringContractProposal).orEmpty(),
            recurringNegotiatedRateMinor = money["recurringNegotiatedRate"],
            recurringProposalStatus = map.optionalString("recurringProposalStatus", cached?.recurringProposalStatus).orEmpty()
        )
    }

    /** A confirmed server projection may refresh or remove worker-visible job assignments. */
    fun mergeParticipantJobs(
        localJobs: List<JobPostEntity>,
        state: QuoteWorkflowState,
        uid: String
    ): List<JobPostEntity> {
        if (!state.confirmed) return localJobs
        val localById = localJobs.associateBy { it.id }
        val remoteById = state.jobs.associateBy { it.requiredString("id") }
        val merged = linkedMapOf<String, JobPostEntity>()

        for (local in localJobs) {
            val remote = remoteById[local.id]
            when {
                remote != null && isParticipant(remote, uid) -> merged[local.id] = job(remote, local)
                local.postedByUid == uid -> merged[local.id] = local
                isOpenFeedJob(local) -> merged[local.id] = local
                // A locally cached assignment absent from a confirmed server read is not kept alive.
                local.assignedProviderUid == uid -> Unit
            }
        }
        for ((id, remote) in remoteById) {
            if (id !in merged && isParticipant(remote, uid)) {
                merged[id] = job(remote, localById[id])
            }
        }
        return merged.values.toList()
    }

    /** Confirmed bounded readback; malformed rows fail the entire response rather than vanish. */
    fun read(raw: Any?): QuoteWorkflowState {
        val root = raw.asStringMapOrThrow("quote-state response")
        if (root["success"] != true) throw IllegalArgumentException("Quote-state response is unconfirmed")
        val jobRows = root["jobs"] as? List<*> ?: throw IllegalArgumentException("Quote-state jobs are missing")
        val quoteRows = root["quotes"] as? List<*> ?: throw IllegalArgumentException("Quote-state quotes are missing")
        val jobs = jobRows.map { row ->
            val map = row.asStringMapOrThrow("quote-state job")
            job(map, cached = null)
            map
        }
        val quotes = quoteRows.map { row -> quote(row) }
        return QuoteWorkflowState(jobs = jobs, quotes = quotes, confirmed = true)
    }

    private fun isParticipant(job: Map<String, Any?>, uid: String): Boolean =
        job["postedByUid"] == uid || job["assignedProviderUid"] == uid

    private fun isOpenFeedJob(job: JobPostEntity): Boolean =
        job.assignedProviderUid.isNullOrBlank() &&
            job.status.trim().uppercase() in setOf("REQUESTED", "POSTED", "QUOTED", "QUOTING", "DRAFT")

    private fun Map<String, Any?>.moneyMinor(key: String, cached: Long?): Long? {
        if (!containsKey(key)) return cached
        val value = this[key] ?: return null
        return majorNumberToMinorOrNull(value)
            ?: throw IllegalArgumentException("Job money field $key is not exactly representable")
    }

    private fun majorNumberToMinorOrNull(value: Any): Long? = when (value) {
        is Long -> Money.toMinorUnitsExact(value)
        is Int -> Money.toMinorUnitsExact(value.toLong())
        is Short -> Money.toMinorUnitsExact(value.toLong())
        is Byte -> Money.toMinorUnitsExact(value.toLong())
        is Number -> Money.toMinorUnitsExact(value.toDouble())
        else -> null
    }

    private fun Any?.asLongOrNull(): Long? = when (this) {
        is Long -> this
        is Int -> toLong()
        is Short -> toLong()
        is Byte -> toLong()
        is Number -> {
            val number = toDouble()
            if (number.isFinite() && number >= Long.MIN_VALUE.toDouble() && number < Long.MAX_VALUE.toDouble() && number == kotlin.math.floor(number)) {
                number.toLong().takeIf { it.toDouble() == number }
            } else null
        }
        else -> null
    }

    private fun Any?.asStringMapOrThrow(label: String): Map<String, Any?> =
        (this as? Map<*, *>)?.entries?.map { (key, value) ->
            val stringKey = key as? String ?: throw IllegalArgumentException("$label has a non-string key")
            stringKey to value
        }?.toMap() ?: throw IllegalArgumentException("$label is not an object")

    private fun Map<String, Any?>.requiredString(key: String): String =
        (this[key] as? String)?.takeIf { it.isNotBlank() }
            ?: throw IllegalArgumentException("$key is missing")

    private fun Map<String, Any?>.optionalString(key: String, fallback: String?): String? {
        if (!containsKey(key)) return fallback
        return this[key] as? String ?: throw IllegalArgumentException("$key is not text")
    }

    private fun Map<String, Any?>.optionalDouble(key: String, fallback: Double?): Double? {
        if (!containsKey(key)) return fallback
        val value = this[key] ?: return null
        val number = (value as? Number)?.toDouble() ?: throw IllegalArgumentException("$key is not numeric")
        return number.takeIf { it.isFinite() } ?: throw IllegalArgumentException("$key is not finite")
    }

    private fun Map<String, Any?>.optionalLong(key: String, fallback: Long): Long {
        if (!containsKey(key)) return fallback
        return this[key].asLongOrNull() ?: throw IllegalArgumentException("$key is not an integer")
    }

    private fun Map<String, Any?>.optionalBoolean(key: String, fallback: Boolean): Boolean {
        if (!containsKey(key)) return fallback
        return this[key] as? Boolean ?: throw IllegalArgumentException("$key is not boolean")
    }

    private fun Map<String, Any?>.optionalStringList(key: String, fallback: List<String>): List<String> {
        if (!containsKey(key)) return fallback
        val list = this[key] as? List<*> ?: throw IllegalArgumentException("$key is not a list")
        return list.map { it as? String ?: throw IllegalArgumentException("$key contains non-text data") }
    }

    private fun Map<String, Any?>.requiredFinitePositiveDouble(key: String): Double {
        val value = this[key] as? Number ?: throw IllegalArgumentException("$key is not numeric")
        val number = value.toDouble()
        if (!number.isFinite() || number <= 0.0) throw IllegalArgumentException("$key is invalid")
        return number
    }

    private companion object {
        const val MAX_SAFE_MINOR = 9_007_199_254_740_991L
    }
}
