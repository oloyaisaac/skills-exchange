package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SupportTicketPayloadParserTest {
    private val summary = mapOf(
        "reference" to "SUP-261124-222",
        "subject" to "Help correcting my account name",
        "status" to "WAITING_FOR_USER",
        "createdAt" to 10L,
        "updatedAt" to 20L,
    )

    @Test
    fun `queue payload retains ticket status and paging signal`() {
        val page = SupportTicketPayloadParser.parseList(mapOf("tickets" to listOf(summary), "hasMore" to true))!!
        assertEquals(1, page.tickets.size)
        assertEquals("SUP-261124-222", page.tickets.single().reference)
        assertEquals("WAITING_FOR_USER", page.tickets.single().status)
        assertTrue(page.hasMore)
    }

    @Test
    fun `thread parser accepts only known message authors and preserves server order`() {
        val payload = mapOf(
            "ticket" to (summary + ("messageCount" to 2L)),
            "messages" to listOf(
                mapOf("id" to "first", "authorKind" to "CUSTOMER", "message" to "I need help.", "createdAt" to 10L),
                mapOf("id" to "second", "authorKind" to "SUPPORT", "message" to "We are reviewing it.", "createdAt" to 20L),
            ),
            "hasMoreOlderMessages" to false,
        )
        val thread = SupportTicketPayloadParser.parseThread(payload)!!
        assertEquals(2L, thread.messageCount)
        assertEquals(listOf("CUSTOMER", "SUPPORT"), thread.messages.map { it.authorKind })
        assertFalse(thread.hasMoreOlderMessages)
    }

    @Test
    fun `malformed references, unknown statuses and incomplete success responses fail closed`() {
        assertNull(SupportTicketPayloadParser.parseMutation(mapOf("reference" to "BUG-261124-222", "status" to "OPEN")))
        assertNull(SupportTicketPayloadParser.parseMutation(mapOf("reference" to "SUP-261124-222", "status" to "REOPENED")))
        assertNull(SupportTicketPayloadParser.parseList(mapOf("tickets" to listOf(summary + ("status" to "UNKNOWN")))))
        assertNull(SupportTicketPayloadParser.parseThread(mapOf("ticket" to summary, "messages" to listOf("not a message"))))
        assertNull(SupportTicketPayloadParser.parseList(null))
    }
}
