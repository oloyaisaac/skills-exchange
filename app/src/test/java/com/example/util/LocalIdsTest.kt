package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R04: ids generated on this device are the primary keys of tables inserted with
 * `OnConflictStrategy.REPLACE`, so the id must be unique or the second write replaces the first.
 *
 * These tests pin the two properties that pull against each other — time order and uniqueness —
 * because the obvious simplification in either direction silently loses data or scrambles the chat
 * transcript (`ChatMessageDao` reads `ORDER BY id ASC`).
 */
class LocalIdsTest {

    @Test
    fun `ids are unique even when generated in the same millisecond`() {
        // A tight loop is the realistic collision case: a drain loop, a retry, a double tap. This is
        // also what a millisecond-only id fails — all N of these would be the same string.
        val ids = List(2_000) { LocalIds.chatMessage() }
        assertEquals("ids collided: ${ids.size - ids.toSet().size} duplicates", ids.size, ids.toSet().size)
    }

    @Test
    fun `chat ids keep a 13-digit millisecond stamp after the prefix`() {
        // 13 digits until the year 2286; fixed width is what makes `ORDER BY id ASC` a time order.
        val id = LocalIds.chatMessage()
        assertTrue("must keep the msg_ kind marker: $id", id.startsWith("msg_"))
        val stamp = id.removePrefix("msg_").substringBefore('_')
        assertEquals("stamp must be 13 characters: $id", 13, stamp.length)
        assertTrue("stamp must be all digits: $id", stamp.all { it.isDigit() })
        assertTrue("suffix must not be blank: $id", id.substringAfter('_').isNotBlank())
    }

    @Test
    fun `ids stay in time order across a clock tick`() {
        // Ordering is by plain string comparison, so a later id must sort after an earlier one.
        val earlier = LocalIds.of("audit")
        Thread.sleep(2)
        val later = LocalIds.of("audit")
        assertTrue("$earlier should sort before $later", earlier < later)
        assertNotEquals(earlier, later)
    }

    @Test
    fun `prefix is preserved for each kind`() {
        for (prefix in listOf("audit", "rating", "action", "end", "report", "dispute")) {
            val id = LocalIds.of(prefix)
            assertTrue("expected prefix ${prefix}_: $id", id.startsWith("${prefix}_"))
        }
    }
}
