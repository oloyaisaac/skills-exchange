package com.example.data.remote

import com.example.data.db.SosIncidentEntity
import com.google.firebase.Timestamp
import java.util.Date

/** A warning that means the operator must not read an empty local view as a clear server queue. */
enum class SosQueueReadWarning {
    SERVER_UNAVAILABLE,
    SERVER_MAY_BE_INCOMPLETE
}

/** The desk snapshot keeps visible rows separate from the completeness/availability warning. */
data class AdminSosQueueSnapshot(
    val incidents: List<SosIncidentEntity>,
    val warning: SosQueueReadWarning? = null
)

/** Decoded result of the server queue callable. */
data class SosIncidentQueueResponse(
    val incidents: List<SosIncidentEntity>,
    val mayBeTruncated: Boolean
)

/** A failed server read is distinct from a successful response containing zero incidents. */
sealed class SosQueueCallResult {
    data class Success(val response: SosIncidentQueueResponse) : SosQueueCallResult()
    object Unavailable : SosQueueCallResult()
}

/**
 * REM-082: the admin desk's server/Room reconciliation contract.
 *
 * The server is authoritative for matching incident IDs; Room-only active rows are retained because
 * an SOS may have been saved locally while its best-effort server mirror was offline. A server
 * CLEARED row removes a stale local active/acknowledged mirror. The callable currently returns at
 * most 50 records, so a full page is explicitly marked as potentially incomplete rather than being
 * presented as a complete queue.
 */
object SosIncidentQueue {
    const val ADMIN_QUEUE_PURPOSE_REF = "operator_sos_queue_refresh"

    private const val SERVER_ROW_LIMIT = 50
    private const val MAX_SAFE_INTEGER = 9_007_199_254_740_991.0

    fun merge(
        local: List<SosIncidentEntity>,
        server: List<SosIncidentEntity>
    ): List<SosIncidentEntity> {
        val merged = linkedMapOf<String, SosIncidentEntity>()
        local.forEach { incident ->
            if (incident.status == SosIncidentEntity.STATUS_ACTIVE ||
                incident.status == SosIncidentEntity.STATUS_ACKNOWLEDGED
            ) {
                merged[incident.id] = incident
            }
        }
        server.forEach { incident ->
            if (incident.status == SosIncidentEntity.STATUS_CLEARED) {
                // A server-confirmed close supersedes a stale local active/acknowledged mirror.
                merged.remove(incident.id)
            } else {
                // The server copy wins for duplicate IDs; never let a stale local status override it.
                // Unknown server states remain visible for review, but the UI disables transitions.
                merged[incident.id] = incident
            }
        }
        return merged.values.sortedWith(
            compareByDescending<SosIncidentEntity> { it.raisedAt }.thenBy { it.id }
        )
    }

    fun snapshot(
        local: List<SosIncidentEntity>,
        result: SosQueueCallResult
    ): AdminSosQueueSnapshot = when (result) {
        is SosQueueCallResult.Success -> AdminSosQueueSnapshot(
            incidents = merge(local, result.response.incidents),
            warning = if (result.response.mayBeTruncated) {
                SosQueueReadWarning.SERVER_MAY_BE_INCOMPLETE
            } else {
                null
            }
        )
        SosQueueCallResult.Unavailable -> AdminSosQueueSnapshot(
            incidents = merge(local, emptyList()),
            warning = SosQueueReadWarning.SERVER_UNAVAILABLE
        )
    }

    /** Decode the exact callable envelope; malformed or absent data is an error, never an empty queue. */
    fun fromCallablePayload(payload: Any?): SosIncidentQueueResponse {
        val body = payload as? Map<*, *>
            ?: throw IllegalArgumentException("The SOS queue response was not an object.")
        require(body["success"] == true) { "The SOS queue response was not confirmed." }
        val rawIncidents = body["incidents"] as? List<*>
            ?: throw IllegalArgumentException("The SOS queue response omitted its incidents list.")
        val incidents = rawIncidents.map(::fromServerRecord)
        return SosIncidentQueueResponse(
            incidents = incidents,
            mayBeTruncated = rawIncidents.size >= SERVER_ROW_LIMIT
        )
    }

    /**
     * Decode one server-owned incident without inventing an ID, job, location or timestamp.
     *
     * Optional legacy identity/district fields remain optional; the desk already renders absent party
     * identity as unknown. Coordinates and the event time are required because a zero/default value
     * would present fabricated location or ordering evidence.
     */
    fun fromServerRecord(value: Any?): SosIncidentEntity {
        val row = value as? Map<*, *>
            ?: throw IllegalArgumentException("An SOS queue incident was not an object.")
        val id = requiredId(row["id"], "id")
        val jobId = requiredId(row["jobId"], "jobId")
        val status = (row["status"] as? String)
            ?.takeIf { it.isNotBlank() }
            ?: throw IllegalArgumentException("SOS incident status is missing.")

        val postedByUid = optionalString(row, "postedByUid")
            ?: optionalString(row, "jobOwnerUid")
            ?: ""
        return SosIncidentEntity(
            id = id,
            jobId = jobId,
            postedByUid = postedByUid,
            assignedProviderId = optionalString(row, "assignedProviderId"),
            assignedProviderUid = optionalString(row, "assignedProviderUid"),
            status = status,
            latitude = requiredCoordinate(row["latitude"], "latitude", -90.0, 90.0),
            longitude = requiredCoordinate(row["longitude"], "longitude", -180.0, 180.0),
            district = optionalString(row, "district") ?: "",
            raisedAt = requiredMillis(row["raisedAt"], "raisedAt"),
            acknowledgedAt = optionalMillis(row["acknowledgedAt"], "acknowledgedAt"),
            clearedAt = optionalMillis(row["clearedAt"], "clearedAt"),
            clearedBy = optionalString(row, "clearedBy"),
            firestoreMirrored = true
        )
    }

    private fun requiredId(value: Any?, field: String): String {
        val id = value as? String
            ?: throw IllegalArgumentException("SOS incident $field is missing.")
        require(id.isNotBlank() && id.length <= 180 && id.trim() == id && id != "." && id != "..") {
            "SOS incident $field is invalid."
        }
        require(id.none { it == '/' || it.code < 32 || it.code == 127 }) {
            "SOS incident $field is invalid."
        }
        return id
    }

    private fun optionalString(row: Map<*, *>, field: String): String? {
        val value = row[field] ?: return null
        return value as? String ?: throw IllegalArgumentException("SOS incident $field is malformed.")
    }

    private fun requiredCoordinate(value: Any?, field: String, min: Double, max: Double): Double {
        val number = (value as? Number)?.toDouble()
            ?: throw IllegalArgumentException("SOS incident $field is missing.")
        require(number.isFinite() && number in min..max) { "SOS incident $field is invalid." }
        return number
    }

    private fun requiredMillis(value: Any?, field: String): Long =
        millis(value, field)?.takeIf { it in 0..MAX_SAFE_INTEGER.toLong() }
            ?: throw IllegalArgumentException("SOS incident $field is missing or invalid.")

    private fun optionalMillis(value: Any?, field: String): Long =
        if (value == null) 0L else millis(value, field)
            ?.takeIf { it in 0..MAX_SAFE_INTEGER.toLong() }
            ?: throw IllegalArgumentException("SOS incident $field is malformed.")

    private fun millis(value: Any?, field: String): Long? = when (value) {
        is Number -> exactMillis(value, field)
        is Date -> value.time
        is Timestamp -> value.toDate().time
        is Map<*, *> -> timestampMapMillis(value, field)
        else -> null
    }

    private fun exactMillis(value: Number, field: String): Long? {
        if (value is Long) {
            require(value >= 0L && value <= MAX_SAFE_INTEGER.toLong()) {
                "SOS incident $field is invalid."
            }
            return value
        }
        val number = value.toDouble()
        if (!number.isFinite() || number < 0.0 || number > MAX_SAFE_INTEGER || number % 1.0 != 0.0) {
            throw IllegalArgumentException("SOS incident $field is invalid.")
        }
        return number.toLong()
    }

    private fun timestampMapMillis(value: Map<*, *>, field: String): Long {
        val secondsValue = value["seconds"] ?: value["_seconds"]
            ?: throw IllegalArgumentException("SOS incident $field timestamp is malformed.")
        val seconds = exactWholeNumber(secondsValue, field)
        val nanosValue = value["nanoseconds"] ?: value["_nanoseconds"] ?: 0L
        val nanos = exactWholeNumber(nanosValue, field)
        require(nanos in 0L until 1_000_000_000L) {
            "SOS incident $field timestamp is malformed."
        }
        val result = try {
            Math.addExact(Math.multiplyExact(seconds, 1_000L), nanos / 1_000_000L)
        } catch (_: ArithmeticException) {
            throw IllegalArgumentException("SOS incident $field timestamp is out of range.")
        }
        require(result in 0..MAX_SAFE_INTEGER.toLong()) {
            "SOS incident $field timestamp is out of range."
        }
        return result
    }

    private fun exactWholeNumber(value: Any?, field: String): Long {
        val number = value as? Number
            ?: throw IllegalArgumentException("SOS incident $field timestamp is malformed.")
        if (number is Long) return number
        val double = number.toDouble()
        if (!double.isFinite() || double < Long.MIN_VALUE.toDouble() ||
            double >= Long.MAX_VALUE.toDouble() || double % 1.0 != 0.0
        ) {
            throw IllegalArgumentException("SOS incident $field timestamp is malformed.")
        }
        return double.toLong()
    }
}
