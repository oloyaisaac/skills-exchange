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

/** Operator-review state; it is distinct from the completion/activation decision. */
enum class WorkerTrainingReviewStatus {
    UNCONFIRMED, NOT_REQUESTED, PENDING_REVIEW, CHANGES_REQUIRED, APPROVED;

    companion object {
        fun fromPayload(payload: Any?): WorkerTrainingReviewStatus = when (payload) {
            null, "NOT_REQUESTED" -> NOT_REQUESTED // legacy server rows predate the review workflow
            "PENDING_REVIEW" -> PENDING_REVIEW
            "CHANGES_REQUIRED" -> CHANGES_REQUIRED
            "APPROVED" -> APPROVED
            else -> UNCONFIRMED
        }
    }
}

/** A strict, owner-scoped projection of the protected Firestore record. */
data class WorkerTrainingServerState(
    val status: WorkerTrainingStatus,
    val reviewStatus: WorkerTrainingReviewStatus,
    val reviewFeedback: String? = null
) {
    companion object {
        fun fromPayload(payload: Any?): WorkerTrainingServerState {
            val map = payload as? Map<*, *> ?: return WorkerTrainingServerState(
                WorkerTrainingStatus.UNCONFIRMED,
                WorkerTrainingReviewStatus.UNCONFIRMED
            )
            return WorkerTrainingServerState(
                status = WorkerTrainingStatus.fromPayload(map),
                reviewStatus = WorkerTrainingReviewStatus.fromPayload(map["reviewStatus"]),
                reviewFeedback = (map["reviewFeedback"] as? String)?.takeIf { it.isNotBlank() }
            )
        }

        val UNCONFIRMED = WorkerTrainingServerState(
            WorkerTrainingStatus.UNCONFIRMED,
            WorkerTrainingReviewStatus.UNCONFIRMED
        )
    }
}

/** Outcome of the worker's idempotent request for operator verification. */
enum class TrainingReviewRequestOutcome {
    IDLE,
    SUBMITTING,
    SUBMITTED,
    ALREADY_PENDING,
    ALREADY_COMPLETED,
    FAILED_UNAUTHENTICATED,
    FAILED_PREREQUISITE,
    FAILED_NETWORK,
    FAILED_SERVER,
    FAILED_ACCOUNT_CHANGED
}

data class TrainingReviewRequestResult(
    val outcome: TrainingReviewRequestOutcome,
    val state: WorkerTrainingServerState? = null
)

/** Prevent a delayed response from one account being rendered for another. */
data class TrainingAuthorityState(
    val ownerUid: String? = null,
    val status: WorkerTrainingStatus = WorkerTrainingStatus.UNCONFIRMED,
    val reviewStatus: WorkerTrainingReviewStatus = WorkerTrainingReviewStatus.UNCONFIRMED,
    val reviewFeedback: String? = null,
    val requestOutcome: TrainingReviewRequestOutcome = TrainingReviewRequestOutcome.IDLE
)
