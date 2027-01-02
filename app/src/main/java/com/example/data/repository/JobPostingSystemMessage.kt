package com.example.data.repository

/**
 * Honest local status copy for a newly saved job. A Room save, Firestore acknowledgement, dispatch
 * decision, push/SMS send, and worker receipt are different events; this message must never collapse
 * them into "broadcasted" or "delivered".
 */
internal object JobPostingSystemMessage {
    private const val WORKER_DELIVERY_NOT_CONFIRMED =
        "Worker notification and worker receipt are not confirmed."

    fun forMirrorState(serverAcknowledged: Boolean, outboxStatus: String?): String {
        if (serverAcknowledged) {
            return "The server acknowledged the current job record. $WORKER_DELIVERY_NOT_CONFIRMED"
        }
        return when (outboxStatus?.trim()?.uppercase()) {
            "PENDING" ->
                "This job is saved on this device. Server acknowledgement is not confirmed; a sync retry is queued. " +
                    WORKER_DELIVERY_NOT_CONFIRMED
            "FAILED" ->
                "This job is saved on this device. Server acknowledgement is not confirmed; sync retries need attention. " +
                    WORKER_DELIVERY_NOT_CONFIRMED
            else ->
                "This job is saved on this device. Server acknowledgement is not confirmed. " +
                    WORKER_DELIVERY_NOT_CONFIRMED
        }
    }
}
