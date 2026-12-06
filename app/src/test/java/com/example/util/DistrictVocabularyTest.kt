package com.example.util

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
}
