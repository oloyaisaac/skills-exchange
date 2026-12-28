package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

@RunWith(JUnit4::class)
class FirebaseMaintenanceStatusParserTest {

    @Test
    fun `an explicit empty pause list is a valid no-interruption response`() {
        val parsed = FirebaseService.parseMaintenanceStatusResponse(
            mapOf("paused" to emptyList<Any>(), "canManage" to false)
        )

        assertTrue(parsed.pauses.isEmpty())
        assertFalse(parsed.canManage)
    }

    @Test
    fun `a customer pause parses without an operator window id`() {
        val parsed = FirebaseService.parseMaintenanceStatusResponse(
            mapOf(
                "paused" to listOf(
                    mapOf(
                        "capability" to "PAYMENTS",
                        "reason" to "Payment processing is being restored.",
                        "expectedEndAt" to 1_800_000_000_000L,
                        "overdue" to false,
                    )
                ),
                "canManage" to false,
            )
        )

        assertEquals(1, parsed.pauses.size)
        assertEquals("", parsed.pauses.single().windowId)
        assertEquals("PAYMENTS", parsed.pauses.single().capability)
        assertEquals(1_800_000_000_000L, parsed.pauses.single().expectedEndAt)
        assertFalse(parsed.pauses.single().overdue)
    }

    @Test
    fun `missing or malformed response shapes fail instead of becoming all clear`() {
        val completePause = mapOf(
            "capability" to "PAYMENTS",
            "reason" to "Payment processing is being restored.",
            "expectedEndAt" to 1_800_000_000_000L,
            "overdue" to false,
        )
        val malformedResponses = listOf(
            null,
            "not-a-map",
            emptyMap<String, Any>(),
            mapOf("paused" to "not-a-list", "canManage" to false),
            mapOf("paused" to listOf("not-a-pause"), "canManage" to false),
            mapOf("paused" to emptyList<Any>()),
            mapOf("paused" to emptyList<Any>(), "canManage" to "false"),
            mapOf("paused" to listOf(completePause + ("reason" to "  ")), "canManage" to false),
            mapOf("paused" to listOf(completePause + ("expectedEndAt" to Double.NaN)), "canManage" to false),
            mapOf("paused" to listOf(completePause + ("expectedEndAt" to Double.POSITIVE_INFINITY)), "canManage" to false),
            mapOf("paused" to listOf(completePause + ("expectedEndAt" to -1L)), "canManage" to false),
            mapOf("paused" to listOf(completePause + ("expectedEndAt" to Long.MAX_VALUE)), "canManage" to false),
            mapOf("paused" to listOf(completePause + ("expectedEndAt" to 1_800_000_000_000.5)), "canManage" to false),
            mapOf("paused" to listOf(completePause + ("overdue" to "false")), "canManage" to false),
        )

        for (response in malformedResponses) {
            val result = runCatching { FirebaseService.parseMaintenanceStatusResponse(response) }
            assertTrue("malformed response $response must fail parsing", result.isFailure)
        }
    }
}
