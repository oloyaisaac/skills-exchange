package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * F-8.1: a job posted without a resolved district was persisted with the literal placeholder
 * `"Current Location"` and reached no provider, because matching is an equality on the district
 * name. The write boundary now refuses it; these pin what "a real district" means.
 */
class DistrictVocabularyTest {

    @Test
    fun `the Current Location placeholder is not a district`() {
        assertFalse(DistrictVocabulary.isReal("Current Location"))
        assertFalse(DistrictVocabulary.isReal("current location"))
        assertFalse(DistrictVocabulary.isReal("  Current Location  "))
    }

    @Test
    fun `empty and blank are not districts`() {
        assertFalse(DistrictVocabulary.isReal(null))
        assertFalse(DistrictVocabulary.isReal(""))
        assertFalse(DistrictVocabulary.isReal("   "))
    }

    @Test
    fun `sentinel words that name no place are rejected`() {
        for (value in listOf("locating", "Unknown", "N/A", "n/a", "none", "null", "-")) {
            assertFalse("'$value' must not be treated as a district", DistrictVocabulary.isReal(value))
        }
    }

    @Test
    fun `real district names from the picker are accepted`() {
        for (value in listOf("Nakawa", "Kawempe", "Kampala Central", "Sunnyside", "Wakiso")) {
            assertTrue("'$value' is a real district", DistrictVocabulary.isReal(value))
        }
    }

    @Test
    fun `a district containing 'location' as a word is still a real place`() {
        // Only the exact placeholder is rejected; a genuine name that happens to share the word is
        // not collateral damage.
        assertTrue(DistrictVocabulary.isReal("Location Road"))
    }

    // ---- OBS-001: the account drawer rendered "Nakawa District District" on a real device ----

    @Test
    fun `a name that already carries the classifier is not given a second one`() {
        assertEquals("Nakawa District", DistrictVocabulary.displayName("Nakawa District"))
        assertEquals("Wakiso District", DistrictVocabulary.displayName("Wakiso district"))
    }

    @Test
    fun `a bare name receives exactly one classifier`() {
        assertEquals("Kampala District", DistrictVocabulary.displayName("Kampala"))
        assertEquals("Nakawa District", DistrictVocabulary.displayName("  Nakawa  "))
    }

    @Test
    fun `displayName never emits a doubled suffix`() {
        val doubled = listOf(
            "Nakawa District District",
            "Kampala District district",
            "Wakiso  District"
        )
        for (input in doubled) {
            val rendered = DistrictVocabulary.displayName(input)
            assertEquals(
                "displayName produced a doubled classifier for '$input': '$rendered'",
                1,
                Regex("(?i)district").findAll(rendered).count()
            )
        }
    }

    @Test
    fun `blank input renders as an empty string rather than a bare classifier`() {
        assertEquals("", DistrictVocabulary.displayName(null))
        assertEquals("", DistrictVocabulary.displayName(""))
        assertEquals("", DistrictVocabulary.displayName("   "))
    }

    @Test
    fun `canonical strips one or many trailing classifiers`() {
        assertEquals("Nakawa", DistrictVocabulary.canonical("Nakawa District"))
        assertEquals("Nakawa", DistrictVocabulary.canonical("Nakawa District District"))
        assertEquals("Kampala", DistrictVocabulary.canonical("  Kampala  "))
        assertEquals("", DistrictVocabulary.canonical(null))
    }

    @Test
    fun `canonical keeps a classifier that is part of the name`() {
        // "District" only ever appears as a suffix in the register, so a mid-name occurrence is
        // left alone rather than mangled.
        assertEquals("District Road", DistrictVocabulary.canonical("District Road"))
    }

    @Test
    fun `legacy doubles and register names canonicalise to the same value`() {
        // The tolerant reader that keeps pre-fix rows usable without a data migration.
        assertEquals(
            DistrictVocabulary.canonical("Nakawa District District"),
            DistrictVocabulary.canonical("Nakawa")
        )
    }
}
