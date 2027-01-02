package com.example.data

import com.example.data.db.ServiceProviderEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * T11: "find a specialist" must find a specialist from a word a resident would actually type.
 *
 * The tuning that matters is point 4 of [SpecialistSearch]'s contract: a query is expanded through
 * the 125-service catalogue before it is compared to a provider. Typing "leak" must reach a plumber
 * even though no provider row stores the word "leak", because the catalogue maps
 * "Pipe Leak & Burst Repair" -> family Plumbing -> category Construction.
 */
class SpecialistSearchTest {

    private fun provider(
        id: String,
        name: String,
        category: String,
        tagline: String = "",
        bio: String = "",
        neighborhood: String = "Kampala"
    ) = ServiceProviderEntity(
        id = id,
        name = name,
        tagline = tagline,
        category = category,
        neighborhood = neighborhood,
        residenceYears = 3,
        hourlyRateMinor = 5000000L,
        distanceMiles = 1.0,
        rating = 4.5,
        completedJobsCount = 10,
        avgResponseTime = "15 mins",
        isVerifiedResident = true,
        isBackgroundChecked = true,
        bio = bio,
        skillsCsv = "",
        latitude = 0.0,
        longitude = 0.0,
        endorsementsCount = 0
    )

    private val plumber = provider("p1", "Ayo Plumbing Services", "Plumbing", "Pipes and leaks")
    private val electrician = provider("p2", "Kato Electrical", "Electrical", "Wiring and solar")
    private val mechanic = provider("p3", "Boda Motors Garage", "Mechanic", "Engine and brakes")
    private val tutor = provider("p4", "Namono Tutoring", "Tutoring", "Primary maths")
    private val gardener = provider("p5", "Ssempa Gardens", "Gardening", "Lawns and hedges")
    private val cleaner = provider("p6", "Sparkle Cleaning Co", "Cleaning", "House and office")

    private val all = listOf(plumber, electrician, mechanic, tutor, gardener, cleaner)

    @Test
    fun `an empty query returns everything rather than nothing`() {
        // Clearing the box must not empty the screen.
        assertEquals(all, SpecialistSearch.search(all, ""))
        assertEquals(all, SpecialistSearch.search(all, "   "))
    }

    @Test
    fun `a one-letter query is not applied yet`() {
        assertEquals(all, SpecialistSearch.search(all, "a"))
        assertFalse(SpecialistSearch.isActive("a"))
        assertTrue(SpecialistSearch.isActive("pl"))
    }

    @Test
    fun `a provider name matches partially and case-insensitively`() {
        assertEquals(listOf(plumber), SpecialistSearch.search(all, "ayo"))
        assertEquals(listOf(plumber), SpecialistSearch.search(all, "AYO"))
        assertEquals(listOf(electrician), SpecialistSearch.search(all, "kato"))
    }

    @Test
    fun `a legacy provider category matches exactly`() {
        assertEquals(listOf(plumber), SpecialistSearch.search(all, "Plumbing"))
        assertEquals(listOf(mechanic), SpecialistSearch.search(all, "Mechanic"))
    }

    @Test
    fun `a catalogue category reaches the providers in it`() {
        // "Construction" is a catalogue category. It is not stored on any provider row, but it must
        // still find the plumber, the electrician and (via Carpentry's absence here) not the rest.
        val result = SpecialistSearch.search(all, "Construction")
        assertTrue("a plumber is Construction", result.contains(plumber))
        assertTrue("an electrician is Construction", result.contains(electrician))
        assertFalse("a tutor is not Construction", result.contains(tutor))
    }

    @Test
    fun `a service name in the catalogue reaches a provider that never stored that word`() {
        // The whole point of the expansion. No provider row contains "leak" as a category.
        val result = SpecialistSearch.search(all, "Pipe Leak")
        assertTrue("'Pipe Leak' must reach the plumber", result.contains(plumber))
        assertFalse("'Pipe Leak' must not reach the tutor", result.contains(tutor))
    }

    @Test
    fun `a partial skill-family word reaches the right trade`() {
        assertTrue(SpecialistSearch.search(all, "solar").contains(electrician))
        assertTrue(SpecialistSearch.search(all, "wiring").contains(electrician))
        assertTrue(SpecialistSearch.search(all, "lawn").contains(gardener))
    }

    @Test
    fun `a family query does not widen to every trade in its category`() {
        // "lawn" resolves to the Gardening family. Gardening sits under the Cleaning *category*, so a
        // category-wide fallback pulled in a house cleaner for a lawn-mowing search. The family is the
        // finer answer and the only one the resident asked for.
        val result = SpecialistSearch.search(all, "lawn")
        assertEquals(listOf(gardener), result)
        assertFalse("a house cleaner does not mow lawns", result.contains(cleaner))
    }

    @Test
    fun `a category query does not sweep in an unrelated family that shares the word`() {
        // "Construction" is a category. The catalogue also contains a service called
        // "Post-Construction Cleanup", so a substring expansion through service names made the
        // category query match the Cleaning family too. An exact category word matches its category.
        val result = SpecialistSearch.search(all, "Construction")
        assertEquals(listOf(plumber, electrician), result)
        assertFalse("Construction is not Cleaning", result.contains(cleaner))
        assertFalse("Construction is not Gardening", result.contains(gardener))
    }

    @Test
    fun `matches agrees with search for every provider and query`() {
        // `search` delegates to `matches`, and the ViewModel filters one row at a time with
        // `matches` as it iterates. If the two ever disagree, the dashboard and the tests would be
        // exercising different rules, which is the failure this pins shut.
        val queries = listOf("", "a", "pl", "Plumbing", "Construction", "lawn", "Pipe Leak",
            "solar", "ayo", "zzzzqqq", "Kampala")
        for (query in queries) {
            val viaSearch = SpecialistSearch.search(all, query)
            val viaMatches = all.filter { SpecialistSearch.matches(it, query) }
            assertEquals("search and matches disagree on '$query'", viaSearch, viaMatches)
        }
    }

    @Test
    fun `an inactive query matches every provider`() {
        // The ViewModel calls `matches` for every row even when the box is empty; returning false
        // there would empty the dashboard the moment it loads.
        assertTrue(SpecialistSearch.matches(plumber, ""))
        assertTrue(SpecialistSearch.matches(plumber, "a"))
        assertTrue(SpecialistSearch.matches(mechanic, "  "))
    }

    @Test
    fun `a neighbourhood is searchable`() {
        val inNakawa = provider("p7", "Someone", "Cleaning", neighborhood = "Nakawa Division")
        assertTrue(SpecialistSearch.search(listOf(inNakawa), "Nakawa").contains(inNakawa))
    }

    @Test
    fun `a nonsense query returns nothing instead of everything`() {
        // The failure mode to avoid: a query that matches nothing silently showing the full list,
        // which looks like search is broken rather than empty.
        assertEquals(emptyList<ServiceProviderEntity>(), SpecialistSearch.search(all, "zzzzqqq"))
    }

    @Test
    fun `results preserve the caller's ordering`() {
        // The caller has already sorted by distance or rating; search must not reorder.
        val result = SpecialistSearch.search(all, "Construction")
        assertEquals(listOf(plumber, electrician), result)
    }

    @Test
    fun `matchReason explains a catalogue-based match and stays quiet otherwise`() {
        assertEquals("Plumbing", SpecialistSearch.matchReason("plumbing", plumber))
        assertNull(SpecialistSearch.matchReason("", plumber))
        assertNull(SpecialistSearch.matchReason("zzzzqqq", plumber))
    }
}
