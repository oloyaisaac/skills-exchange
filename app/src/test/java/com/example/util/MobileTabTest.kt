package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * REM-003, "navigation typed": the primary destination was a bare `String`.
 *
 * These pin the two properties the change is for, and each one is phrased as the *bug* it prevents
 * rather than as the shape of the type:
 *
 *   1. an id that names no destination is distinguishable from a chosen one, so the rendering `when`
 *      cannot fall through to the provider list and look like a layout bug;
 *   2. the set of destinations the bottom bar shows is the same set the renderer switches on, so a
 *      fourth tab cannot be added to one and forgotten in the other.
 *
 * A test that only asserted `MobileTab.fromId("Map") == MobileTab.Map` would pass for an
 * implementation that also returned `List` for junk -- which is exactly the old behaviour.
 */
class MobileTabTest {

    @Test
    fun `an id that names no destination is refused rather than becoming the list`() {
        // The old code could not express this: every string was stored and the `else` branch drew
        // the provider list, so "Job" (a typo for "Jobs") was indistinguishable from choosing List.
        assertNull("a near-miss must not silently select a destination", MobileTab.fromId("Job"))
        assertNull(MobileTab.fromId(""))
        assertNull(MobileTab.fromId("   "))
        assertNull(MobileTab.fromId(null))
        assertNull(MobileTab.fromId("Listt"))
        // NOT "Jobs ": that trims to a real id and resolves -- see the case/padding test. Asserting
        // it were refused would have tested my own formatting, not the destination set. Found because
        // a faithful port of the resolution logic failed against the "correct" implementation.
    }

    @Test
    fun `every destination round-trips through its id`() {
        for (tab in MobileTab.entries) {
            assertEquals("$tab must be recoverable from its own id", tab, MobileTab.fromId(tab.id))
        }
    }

    @Test
    fun `the default is a real destination, and refusing is still not the default`() {
        assertEquals(MobileTab.Providers, MobileTab.default)
        assertTrue("the default must be one of the destinations", MobileTab.default in MobileTab.entries)
        // The distinction that matters: an unknown id is refused by fromId even though a default
        // exists. If `fromId` ever "helpfully" returned it, the test above would still pass and the
        // bug would be back -- so assert the refusal here, next to the default.
        assertNull(MobileTab.fromId("junk"))
        assertNull(MobileTab.fromId(null))
    }

    @Test
    fun `ids are unique and entry order is stable`() {
        val ids = MobileTab.entries.map { it.id }
        assertEquals("a duplicate id makes the selected tab ambiguous", ids.size, ids.toSet().size)
        // The bar is drawn in this order; a reordering is a UI change and should be deliberate.
        assertEquals(listOf("Providers", "Map", "Jobs"), ids)
    }

    @Test
    fun `ids and labels are non-blank and distinct`() {
        for (tab in MobileTab.entries) {
            assertTrue("$tab needs an id", tab.id.isNotBlank())
            assertTrue("$tab needs a label", tab.label.isNotBlank())
        }
        val labels = MobileTab.entries.map { it.label }
        assertEquals("two tabs with one label are not distinguishable to a screen reader", labels.size, labels.toSet().size)
    }

    @Test
    fun `an id differing only in case or padding still selects its destination`() {
        // Ids travel through persistence and restore paths that may normalise differently. The
        // strictness in the refusal test above is about UNKNOWN ids, not about formatting.
        assertEquals(MobileTab.Map, MobileTab.fromId("map"))
        assertEquals(MobileTab.Map, MobileTab.fromId("  MAP  "))
        assertEquals(MobileTab.Jobs, MobileTab.fromId("jobs"))
    }

    @Test
    fun `a label is not accepted as an id just because it reads like one`() {
        // `Providers` is both the id and the label, so it is the one case this cannot say anything
        // about -- skipping it is the honest thing, not a loophole: for that destination the two
        // strings really are the same. For the others, a label is display text ("Map View"), and
        // accepting one as an id would resurrect the stringly-typed confusion with two names for
        // the same destination.
        var checked = 0
        for (tab in MobileTab.entries) {
            if (tab.label == tab.id) continue
            checked += 1
            assertNull(
                "the label of $tab must not also be accepted as an id",
                MobileTab.fromId(tab.label)
            )
        }
        assertTrue("this test must actually exercise a destination with a distinct label", checked > 0)
    }
}
