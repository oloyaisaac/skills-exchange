package com.example.data.remote

/** A filing receipt is a server observation, never a locally constructed dispute or status. */
object DisputeFilingReceipt {
    const val UNCONFIRMED = "Filing could not be confirmed. Check existing disputes before retrying."

    private val referencePattern = Regex("^DSP-\\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3,}$")

    private fun validId(value: Any?): String? = (value as? String)?.takeIf { id ->
        id.isNotEmpty() && id.length <= 128 && id != "." && id != ".." &&
            id.none { it.isWhitespace() || it == '/' || it.code < 32 || it.code == 127 }
    }

    private fun validReference(value: Any?): String? = (value as? String)?.takeIf { reference ->
        referencePattern.matches(reference)
    }

    fun fromPayload(payload: Any?, expectedJobId: String, expectedOwnerUid: String): DisputeFiledResult.Filed? {
        val data = payload as? Map<*, *> ?: return null
        val disputeId = validId(data["disputeId"]) ?: return null
        val jobId = validId(data["jobId"]) ?: return null
        val reportedBy = validId(data["reportedBy"]) ?: return null
        val reportedUserId = validId(data["reportedUserId"]) ?: return null
        val reference = validReference(data["reference"]) ?: return null
        if (jobId != expectedJobId || reportedBy != expectedOwnerUid || reportedBy == reportedUserId ||
            data["status"] != "AWAITING_RESPONSE") return null
        val deadline = (data["responseDeadline"] as? Number)?.toDouble() ?: return null
        if (!deadline.isFinite() || deadline <= 0 || deadline > 9_007_199_254_740_991.0 || deadline % 1.0 != 0.0) return null
        return DisputeFiledResult.Filed(disputeId, deadline.toLong(), jobId, reportedBy, reportedUserId, reference)
    }
}
