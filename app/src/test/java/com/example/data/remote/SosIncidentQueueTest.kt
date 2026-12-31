package com.example.data.remote

import com.example.data.db.SosIncidentEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SosIncidentQueueTest {
    private fun serverRow(
        id: String = "sos_server_1",
        jobId: String = "job_server_1",
        status: String = SosIncidentEntity.STATUS_ACTIVE,
        raisedAt: Any = 1_700_000_000_000L
    ): Map<String, Any?> = mapOf(
        "id" to id,
        "jobId" to jobId,
        "postedByUid" to "raiser_uid",
        "assignedProviderUid" to "provider_uid",
        "status" to status,
        "latitude" to 0.35,
        "longitude" to 32.55,
        "district" to "Kira",
        "raisedAt" to raisedAt
    )

    private fun localIncident(
        id: String,
        status: String = SosIncidentEntity.STATUS_ACTIVE,
        raisedAt: Long = 1_600_000_000_000L,
        district: String = "Local"
    ) = SosIncidentEntity(
        id = id,
        jobId = "job_$id",
        postedByUid = "local_raiser",
        assignedProviderId = null,
        assignedProviderUid = null,
        status = status,
        latitude = 0.3,
        longitude = 32.5,
        district = district,
        raisedAt = raisedAt,
        firestoreMirrored = false
    )

    @Test
    fun `server-only incidents reach the merged desk snapshot`() {
        val response = SosIncidentQueue.fromCallablePayload(
            mapOf("success" to true, "incidents" to listOf(serverRow()))
        )

        val snapshot = SosIncidentQueue.snapshot(
            local = emptyList(),
            result = SosQueueCallResult.Success(response)
        )

        assertEquals(1, snapshot.incidents.size)
        assertEquals("sos_server_1", snapshot.incidents.single().id)
        assertEquals("job_server_1", snapshot.incidents.single().jobId)
        assertEquals(0.35, snapshot.incidents.single().latitude, 0.0)
        assertEquals("Kira", snapshot.incidents.single().district)
        assertTrue(snapshot.incidents.single().firestoreMirrored)
        assertNull(snapshot.warning)
    }

    @Test
    fun `a server merge retains unrelated Room-only incidents`() {
        val localOnly = localIncident(id = "local_only")
        val serverOnly = SosIncidentQueue.fromServerRecord(serverRow())

        val merged = SosIncidentQueue.merge(listOf(localOnly), listOf(serverOnly))

        assertEquals(setOf("local_only", "sos_server_1"), merged.map { it.id }.toSet())
    }

    @Test
    fun `server copy wins a duplicate and a server-cleared row removes a stale local alert`() {
        val local = localIncident(id = "same", status = SosIncidentEntity.STATUS_ACTIVE)
        val serverAcknowledged = SosIncidentQueue.fromServerRecord(
            serverRow(
                id = "same",
                jobId = "job_same",
                status = SosIncidentEntity.STATUS_ACKNOWLEDGED,
                raisedAt = 1_700_000_000_000L
            ) + ("district" to "Server") +
                ("acknowledgedAt" to mapOf("_seconds" to 1_700_000_000L, "_nanoseconds" to 987_654_321L))
        )

        val merged = SosIncidentQueue.merge(listOf(local), listOf(serverAcknowledged))
        assertEquals(1, merged.size)
        assertEquals(SosIncidentEntity.STATUS_ACKNOWLEDGED, merged.single().status)
        assertEquals("Server", merged.single().district)
        assertEquals(1_700_000_000_987L, merged.single().acknowledgedAt)

        val serverCleared = SosIncidentQueue.fromServerRecord(
            serverRow(id = "same", jobId = "job_same", status = SosIncidentEntity.STATUS_CLEARED) +
                ("clearedAt" to 1_700_000_100_000L) + ("clearedBy" to "admin_uid")
        )
        assertTrue(SosIncidentQueue.merge(listOf(local), listOf(serverCleared)).isEmpty())
    }

    @Test
    fun `confirmed empty response differs from an unavailable server`() {
        val response = SosIncidentQueue.fromCallablePayload(mapOf("success" to true, "incidents" to emptyList<Any>()))
        val snapshot = SosIncidentQueue.snapshot(emptyList(), SosQueueCallResult.Success(response))

        assertTrue(snapshot.incidents.isEmpty())
        assertNull(snapshot.warning)
    }

    @Test
    fun `an unavailable server keeps local incidents but carries a non-clear warning`() {
        val local = localIncident(id = "local_only")
        val snapshot = SosIncidentQueue.snapshot(listOf(local), SosQueueCallResult.Unavailable)

        assertEquals(listOf("local_only"), snapshot.incidents.map { it.id })
        assertEquals(SosQueueReadWarning.SERVER_UNAVAILABLE, snapshot.warning)
    }

    @Test
    fun `a full response page is not represented as a complete queue`() {
        val rows = (0 until 50).map { index ->
            serverRow(id = "sos_$index", jobId = "job_$index", raisedAt = 1_700_000_000_000L + index)
        }
        val response = SosIncidentQueue.fromCallablePayload(mapOf("success" to true, "incidents" to rows))
        val snapshot = SosIncidentQueue.snapshot(emptyList(), SosQueueCallResult.Success(response))

        assertEquals(50, snapshot.incidents.size)
        assertTrue(response.mayBeTruncated)
        assertEquals(SosQueueReadWarning.SERVER_MAY_BE_INCOMPLETE, snapshot.warning)
    }

    @Test
    fun `malformed response does not become a successful empty queue`() {
        try {
            SosIncidentQueue.fromCallablePayload(mapOf("success" to true))
            throw AssertionError("missing incidents must be rejected")
        } catch (expected: IllegalArgumentException) {
            assertTrue(expected.message.orEmpty().contains("incidents"))
        }

        try {
            SosIncidentQueue.fromCallablePayload(mapOf("success" to true, "incidents" to listOf("bad row")))
            throw AssertionError("malformed incident rows must be rejected")
        } catch (expected: IllegalArgumentException) {
            assertFalse(expected.message.orEmpty().isBlank())
        }
    }
}
