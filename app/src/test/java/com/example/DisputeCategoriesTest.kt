package com.example

import com.example.data.db.DisputeReason
import com.example.util.DisputeCategories
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * REM-027: the client's dispute vocabulary and the server's must not drift apart.
 *
 * This exists because they had. The client enum says `QUALITY_ISSUE`; the policy core says `quality`.
 * Nothing compared them while the client wrote straight to Firestore, and the moment filing moved
 * through the server every client reason would have been refused as "unknown dispute category".
 *
 * The first test is the one that matters most: it walks the ENUM, so adding a reason without adding a
 * mapping fails here rather than in production.
 */
class DisputeCategoriesTest {

    @Test
    fun `every client reason maps to a category the server accepts`() {
        for (reason in DisputeReason.entries) {
            val mapped = DisputeCategories.toServer(reason.value)
            assertTrue(
                "${reason.value} mapped to '$mapped', which the server does not accept",
                mapped in DisputeCategories.SERVER_CATEGORIES
            )
        }
    }

    @Test
    fun `the mappings are the specific ones, not all the fallback`() {
        // A mapping that answered `non_completion` for everything would pass the test above and lose
        // every distinction an arbitrator needs, so the specific pairs are pinned.
        assertEquals("quality", DisputeCategories.toServer("QUALITY_ISSUE"))
        assertEquals("no_show", DisputeCategories.toServer("NO_SHOW"))
        assertEquals("non_completion", DisputeCategories.toServer("INCOMPLETE_WORK"))
        assertEquals("overcharge", DisputeCategories.toServer("OVERCHARGING"))
        assertEquals("fraud", DisputeCategories.toServer("MISREPRESENTATION"))
        assertEquals("safety", DisputeCategories.toServer("SAFETY_CONCERN"))
        assertEquals("partial_completion", DisputeCategories.toServer("PARTIAL_WORK"))
        assertEquals("damage", DisputeCategories.toServer("PROPERTY_DAMAGE"))
    }

    @Test
    fun `no server category is unreachable`() {
        // Every category the policy core accepts can be filed from this client. Until REM-027 two
        // could not: an arbitrator had no way to be told the difference between "built nothing" and
        // "built half", or between "poor finish" and "broke it".
        val reachable = DisputeReason.entries.map { DisputeCategories.toServer(it.value) }.toSet()
        assertEquals(
            "every server category must be reachable from a client reason",
            DisputeCategories.SERVER_CATEGORIES,
            reachable
        )
    }

    @Test
    fun `an unrecognised reason falls back rather than reaching the server`() {
        // OTHER, and anything a future enum adds. Passthrough would move the failure to the server,
        // where the person filing cannot act on it.
        assertEquals(DisputeCategories.NON_COMPLETION, DisputeCategories.toServer("OTHER"))
        assertEquals(DisputeCategories.NON_COMPLETION, DisputeCategories.toServer("SOMETHING_NEW"))
    }

    @Test
    fun `mapping tolerates case and surrounding whitespace`() {
        // The value crosses a JSON boundary with no case guarantee.
        assertEquals("quality", DisputeCategories.toServer("  quality_issue  "))
        assertEquals("quality", DisputeCategories.toServer("Quality_Issue"))
    }
}
