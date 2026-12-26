package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Written here, not executed locally without the JDK/Android toolchain. */
class WorkerTrainingStatusTest {
    @Test
    fun `exact server statuses are recognized`() {
        for (status in listOf(WorkerTrainingStatus.NOT_STARTED, WorkerTrainingStatus.IN_PROGRESS, WorkerTrainingStatus.COMPLETED)) {
            assertEquals(status, WorkerTrainingStatus.fromPayload(mapOf("status" to status.name)))
        }
    }

    @Test
    fun `malformed missing and coerced completion is unknown`() {
        for (value in listOf(null, true, 1, "completed", "COMPLETED ", listOf("COMPLETED"), emptyMap<String, String>())) {
            assertEquals(WorkerTrainingStatus.UNCONFIRMED, WorkerTrainingStatus.fromPayload(mapOf("status" to value)))
        }
        assertEquals(WorkerTrainingStatus.UNCONFIRMED, WorkerTrainingStatus.fromPayload(null))
        assertEquals(WorkerTrainingStatus.UNCONFIRMED, WorkerTrainingStatus.fromPayload("COMPLETED"))
    }

    @Test
    fun `client module evidence and profile flags cannot imply completion`() {
        assertEquals(WorkerTrainingStatus.UNCONFIRMED, WorkerTrainingStatus.fromPayload(
            mapOf("completedModules" to listOf(1, 2, 3), "trainingCompleted" to true)
        ))
    }

    @Test
    fun `operator review status is parsed strictly and stays separate from completion`() {
        assertEquals(WorkerTrainingReviewStatus.PENDING_REVIEW, WorkerTrainingReviewStatus.fromPayload("PENDING_REVIEW"))
        assertEquals(WorkerTrainingReviewStatus.CHANGES_REQUIRED, WorkerTrainingReviewStatus.fromPayload("CHANGES_REQUIRED"))
        assertEquals(WorkerTrainingReviewStatus.UNCONFIRMED, WorkerTrainingReviewStatus.fromPayload("APPROVED "))
        val pending = WorkerTrainingServerState.fromPayload(mapOf("status" to "IN_PROGRESS", "reviewStatus" to "PENDING_REVIEW"))
        assertEquals(WorkerTrainingStatus.IN_PROGRESS, pending.status)
        assertEquals(WorkerTrainingReviewStatus.PENDING_REVIEW, pending.reviewStatus)
        assertNull(pending.reviewFeedback)
    }

    @Test
    fun `only exact server completion yields a completed training snapshot`() {
        assertEquals(
            WorkerTrainingStatus.IN_PROGRESS,
            WorkerTrainingServerState.fromPayload(mapOf(
                "status" to "IN_PROGRESS",
                "reviewStatus" to "APPROVED",
                "completedModules" to listOf("platform_rules", "escrow_guidelines", "customer_etiquette"),
                "score" to 100
            )).status
        )
        assertEquals(
            WorkerTrainingStatus.COMPLETED,
            WorkerTrainingServerState.fromPayload(mapOf("status" to "COMPLETED", "reviewStatus" to "APPROVED")).status
        )
    }
}
