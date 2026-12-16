package com.example.data.remote

/** A server observation, never inferred from Room progress, elapsed time or client module taps. */
enum class WorkerTrainingStatus {
    UNCONFIRMED, NOT_STARTED, IN_PROGRESS, COMPLETED;

    companion object {
        fun fromPayload(payload: Any?): WorkerTrainingStatus {
            val status = (payload as? Map<*, *>)?.get("status")
            return when (status) {
                "NOT_STARTED" -> NOT_STARTED
                "IN_PROGRESS" -> IN_PROGRESS
                "COMPLETED" -> COMPLETED
                else -> UNCONFIRMED
            }
        }
    }
}

/** Prevent a delayed response from one account being rendered for another. */
data class TrainingAuthorityState(
    val ownerUid: String? = null,
    val status: WorkerTrainingStatus = WorkerTrainingStatus.UNCONFIRMED
)
