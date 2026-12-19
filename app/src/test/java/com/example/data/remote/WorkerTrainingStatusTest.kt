package com.example.data.remote

import org.junit.Assert.assertEquals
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
}
