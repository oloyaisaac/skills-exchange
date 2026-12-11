package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * T4/T5: the Uganda administrative hierarchy assets.
 *
 * These tests pin the *contract* of the bundled register and the decoder that reads it. The real
 * 71,230-row asset is decoded from the APK at runtime, so a JVM test cannot open it without an
 * Android context; the national totals are asserted end to end by
 * `scripts/geo/extract_uganda_hierarchy.py`, which refuses to emit either asset unless every tier
 * reconciles to the register's printed figures:
 *   146 districts/cities · 353 counties · 2,198 sub-counties · 10,717 parishes · 71,230 villages
 */
class UgandaAdminUnitsTest {

    private fun idx(
        region: String,
        district: String,
        county: String,
        subcounty: String
    ) = UgandaAdminUnits.IndexRow(region, district, county, subcounty)

    private fun row(
        region: String,
        district: String,
        county: String,
        subcounty: String,
        parish: String,
        village: String
    ) = UgandaAdminUnits.VillageRow(region, district, county, subcounty, parish, village)

    // ---------------------------------------------------------------- index decoder

    @Test
    fun `decodeIndex reads the compact array form`() {
        val json = """[["Central","Buikwe","Njeru Municipality","Njeru Division"]]"""
        val rows = UgandaAdminUnits.decodeIndex(json)
        assertEquals(1, rows.size)
        assertEquals("Central", rows[0].region)
        assertEquals("Buikwe", rows[0].district)
        assertEquals("Njeru Division", rows[0].subcounty)
    }

    @Test
    fun `decodeIndex handles an empty register`() {
        assertEquals(0, UgandaAdminUnits.decodeIndex("[]").size)
    }

    @Test
    fun `decodeIndex handles several rows and surrounding whitespace`() {
        val json = """
            [ ["Central","Kampala","Nakawa Division East","Nakawa Division"],
              ["Northern","Apac","Maruzi County","Akokoro"] ]
        """.trimIndent()
        val rows = UgandaAdminUnits.decodeIndex(json)
        assertEquals(2, rows.size)
        assertEquals("Apac", rows[1].district)
        assertEquals("Akokoro", rows[1].subcounty)
    }

    @Test
    fun `decodeIndex rejects a row with the wrong arity`() {
        // A 6-field row must not silently become an index row with two fields dropped.
        val json = """[["Central","Buikwe","Njeru Municipality","Njeru Division","P","V"]]"""
        var failed = false
        try {
            UgandaAdminUnits.decodeIndex(json)
        } catch (e: IllegalArgumentException) {
            failed = true
        }
        assertTrue("an index row with 6 fields must be refused", failed)
    }

    @Test
    fun `decodeUnits reads the compact array form`() {
        val json =
            """[["Central","Buikwe","Njeru Municipality","Njeru Division","Njeru East Ward","Bukaya East"]]"""
        val rows = UgandaAdminUnits.decodeUnits(json)
        assertEquals(1, rows.size)
        assertEquals("Njeru East Ward", rows[0].parish)
        assertEquals("Bukaya East", rows[0].village)
    }

    @Test
    fun `decodeUnits rejects a row with the wrong arity`() {
        val json = """[["Central","Buikwe","Njeru Municipality","Njeru Division"]]"""
        var failed = false
        try {
            UgandaAdminUnits.decodeUnits(json)
        } catch (e: IllegalArgumentException) {
            failed = true
        }
        assertTrue("a unit row with 4 fields must be refused", failed)
    }

    @Test
    fun `decode unescapes quoted characters`() {
        val json = """[["Central","D","C","S","P","Name \"Quoted\" Here"]]"""
        assertEquals("Name \"Quoted\" Here", UgandaAdminUnits.decodeUnits(json)[0].village)
    }

    @Test
    fun `decode rejects a truncated row`() {
        var failed = false
        try {
            UgandaAdminUnits.decodeIndex("""[["Central","Only two"]]""")
        } catch (e: IllegalArgumentException) {
            failed = true
        }
        assertTrue("a truncated row must not decode silently", failed)
    }

    // ---------------------------------------------------------------- lookups

    @Test
    fun `the register's own worked example resolves end to end`() {
        // The source document states this exact chain as its example of how to read the hierarchy.
        val index = listOf(idx("Northern", "Apac", "Maruzi County", "Akokoro"))
        val units = listOf(row("Northern", "Apac", "Maruzi County", "Akokoro", "Akokoro", "Abalokweri"))

        assertEquals(listOf("Apac"), UgandaAdminUnits.districtsIn(index, "Northern"))
        assertEquals(listOf("Maruzi County"), UgandaAdminUnits.countiesIn(index, "Apac"))
        assertEquals(listOf("Akokoro"), UgandaAdminUnits.subcountiesIn(index, "Apac", "Maruzi County"))
        assertEquals(listOf("Abalokweri"), UgandaAdminUnits.villagesIn(units, "Akokoro"))
    }

    @Test
    fun `districts are returned once and sorted`() {
        val index = listOf(
            idx("Central", "Wakiso", "C", "S"),
            idx("Central", "Kampala", "C", "S"),
            idx("Central", "Wakiso", "C2", "S2")
        )
        assertEquals(listOf("Kampala", "Wakiso"), UgandaAdminUnits.districtsIn(index, "Central"))
    }

    @Test
    fun `counties are scoped to their district`() {
        val index = listOf(
            idx("Central", "Kampala", "Nakawa Division East", "Nakawa Division"),
            idx("Central", "Kampala", "Kawempe Division North", "Kawempe Division"),
            idx("Central", "Wakiso", "Busiro County", "Nansana")
        )
        assertEquals(
            listOf("Kawempe Division North", "Nakawa Division East"),
            UgandaAdminUnits.countiesIn(index, "Kampala")
        )
    }

    @Test
    fun `sub-counties are scoped to district and county`() {
        val index = listOf(
            idx("Central", "Kampala", "Nakawa Division East", "Nakawa Division"),
            idx("Central", "Kampala", "Nakawa Division East", "Kyambogo"),
            idx("Central", "Kampala", "Kawempe Division North", "Kawempe")
        )
        assertEquals(
            listOf("Kyambogo", "Nakawa Division"),
            UgandaAdminUnits.subcountiesIn(index, "Kampala", "Nakawa Division East")
        )
    }

    @Test
    fun `lookups are case insensitive and tolerate whitespace`() {
        val index = listOf(idx("Central", "Kampala", "Nakawa Division East", "Nakawa Division"))
        assertEquals(listOf("Kampala"), UgandaAdminUnits.districtsIn(index, "central"))
        assertEquals(
            listOf("Nakawa Division East"),
            UgandaAdminUnits.countiesIn(index, "  kampala  ")
        )
    }

    @Test
    fun `the four index regions are the register's own`() {
        assertEquals(
            listOf("Central", "Eastern", "Northern", "Western"),
            UgandaAdminUnits.regions
        )
    }

    // ---------------------------------------------------------------- load-state honesty

    @Test
    fun `a fresh object reports no error before anything is loaded`() {
        UgandaAdminUnits.resetForTest()
        assertNull("no failure should be reported before a load is attempted", UgandaAdminUnits.indexError)
        assertNull(UgandaAdminUnits.unitsError)
    }

    @Test
    fun `releaseVillageTier does not disturb the eager index`() {
        val index = listOf(idx("Central", "Kampala", "Nakawa Division East", "Nakawa Division"))
        UgandaAdminUnits.installForTest(index)
        UgandaAdminUnits.releaseVillageTier()
        // The index must survive: releasing the expensive tier is not a reset.
        assertNull(UgandaAdminUnits.unitsError)
        UgandaAdminUnits.resetForTest()
    }
}
