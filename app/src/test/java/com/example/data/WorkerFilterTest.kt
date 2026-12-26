package com.example.data

import com.example.data.db.ServiceProviderEntity
import com.example.util.Money
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Requirement 41: structured search, and empty states that tell the truth.
 *
 * The empty-state tests are the important half. A filter UI that returns an empty list without saying why
 * is indistinguishable, to a first-time smartphone user, from a broken app -- and the brief forbids fake
 * results as an alternative. So every explanation is asserted against a list built to produce it.
 */
class WorkerFilterTest {

    private fun provider(
        id: String,
        category: String = "Plumbing",
        neighborhood: String = "Nakawa",
        rating: Double = 4.0,
        hourlyRate: Double = 20_000.0,
        completed: Int = 10,
        kyc: String = "APPROVED",
        activated: Boolean = true
    ) = ServiceProviderEntity(
        id = id,
        name = "Worker $id",
        tagline = "",
        category = category,
        neighborhood = neighborhood,
        residenceYears = 1,
        hourlyRateMinor = Money.toMinorUnitsExact(hourlyRate),
        distanceMiles = 1.0,
        rating = rating,
        completedJobsCount = completed,
        avgResponseTime = "1h",
        isVerifiedResident = true,
        isBackgroundChecked = true,
        bio = "",
        skillsCsv = "",
        latitude = 0.0,
        longitude = 0.0,
        endorsementsCount = 0,
        kycStatus = kyc,
        isActivated = activated
    )

    private val workers = listOf(
        provider("a", rating = 4.8, hourlyRate = 15_000.0, completed = 40),
        provider("b", rating = 3.2, hourlyRate = 50_000.0, completed = 2),
        provider("c", category = "Electrical", rating = 4.1, hourlyRate = 25_000.0, completed = 15),
        provider("d", neighborhood = "Kawempe", rating = 4.5, hourlyRate = 10_000.0, completed = 60),
        provider("e", kyc = "PENDING_REVIEW", rating = 5.0, hourlyRate = 5_000.0, completed = 1),
        provider("f", activated = false, rating = 4.9, hourlyRate = 8_000.0, completed = 30)
    )

    @Test
    fun `an empty filter keeps everyone, so no constraint hides a worker silently`() {
        assertTrue(WorkerFilter.Criteria().isEmpty)
        assertEquals(workers.size, WorkerFilter.apply(workers, WorkerFilter.Criteria()).size)
    }

    @Test
    fun `category, district and price narrow the list`() {
        val plumbing = WorkerFilter.apply(workers, WorkerFilter.Criteria(category = "Plumbing"))
        assertTrue("electrical worker must be excluded", plumbing.none { it.id == "c" })
        assertEquals(5, plumbing.size)

        val kawempe = WorkerFilter.apply(workers, WorkerFilter.Criteria(district = "Kawempe"))
        assertEquals(listOf("d"), kawempe.map { it.id })

        val cheap = WorkerFilter.apply(workers, WorkerFilter.Criteria(maxHourlyRate = 20_000.0))
        assertTrue(cheap.all { it.hourlyRateMinor?.let { rate -> rate <= 2_000_000L } == true })
        assertTrue("expensive worker must be excluded", cheap.none { it.id == "b" })
    }

    @Test
    fun `verified means KYC approved, not a claim in the profile`() {
        val verified = WorkerFilter.apply(workers, WorkerFilter.Criteria(verifiedOnly = true))
        assertTrue("a PENDING_REVIEW worker must not count as verified", verified.none { it.id == "e" })
        assertEquals(5, verified.size)
    }

    @Test
    fun `availability requires both activation and approval`() {
        // "f" is approved but switched off; "e" is switched on but not approved. Neither is available.
        val available = WorkerFilter.apply(workers, WorkerFilter.Criteria(availableNowOnly = true))
        assertTrue(available.none { it.id == "e" })
        assertTrue(available.none { it.id == "f" })
        assertEquals(4, available.size)
    }

    @Test
    fun `default sort puts available workers first, then rating`() {
        val sorted = WorkerFilter.apply(workers, WorkerFilter.Criteria())
        // "f" has the second-highest rating but is switched off, so it must not be at the top.
        assertEquals("a", sorted.first().id)
        // Availability is not "approved": "e" is switched on but PENDING_REVIEW, so it is NOT available.
        // Listing it as available here was wrong and made the assertion below pass for the wrong reason --
        // "f" landed after "e", so the comparison held even though "e" had been misclassified.
        val available = listOf("a", "b", "c", "d")
        val lastAvailable = sorted.indexOfLast { it.id in available }
        val firstUnavailable = sorted.indexOfFirst { it.id !in available }
        assertTrue("an unavailable worker must sort below every available one", firstUnavailable > lastAvailable)
        assertTrue("both unavailable workers come last", sorted.takeLast(2).map { it.id }.toSet() == setOf("e", "f"))
    }

    @Test
    fun `sort is total, so the list does not reshuffle when ratings tie`() {
        val tied = listOf(provider("z", rating = 4.0), provider("y", rating = 4.0), provider("x", rating = 4.0))
        val once = WorkerFilter.apply(tied, WorkerFilter.Criteria(sort = WorkerFilter.Sort.RATING)).map { it.id }
        val twice = WorkerFilter.apply(tied, WorkerFilter.Criteria(sort = WorkerFilter.Sort.RATING)).map { it.id }
        assertEquals(once, twice)
        assertEquals(listOf("x", "y", "z"), once)
    }

    @Test
    fun `price sort is cheapest first and experience sort is most completed first`() {
        val byPrice = WorkerFilter.apply(workers, WorkerFilter.Criteria(sort = WorkerFilter.Sort.PRICE_LOW))
        val pricedRates = byPrice.mapNotNull { it.hourlyRateMinor }
        assertEquals(pricedRates, pricedRates.sorted())
        val byExperience = WorkerFilter.apply(workers, WorkerFilter.Criteria(sort = WorkerFilter.Sort.EXPERIENCE))
        assertEquals(byExperience.map { it.completedJobsCount }, byExperience.map { it.completedJobsCount }.sortedDescending())
    }

    // ---- Empty states ----------------------------------------------------------------------

    @Test
    fun `a non-empty result has nothing to explain`() {
        assertNull(WorkerFilter.explainEmpty(workers, WorkerFilter.Criteria()))
    }

    @Test
    fun `no workers at all is named as such, not blamed on the filter`() {
        val explanation = WorkerFilter.explainEmpty(emptyList(), WorkerFilter.Criteria(category = "Plumbing"))
        assertNotNull(explanation)
        assertEquals(WorkerFilter.EmptyCause.NO_WORKERS_AT_ALL, explanation!!.cause)
    }

    @Test
    fun `a price ceiling that excludes everyone suggests the ceiling, with a measured count`() {
        val explanation = WorkerFilter.explainEmpty(workers, WorkerFilter.Criteria(maxHourlyRate = 1_000.0))
        assertNotNull(explanation)
        assertEquals(WorkerFilter.EmptyCause.FILTERS_TOO_NARROW, explanation!!.cause)
        val price = explanation.suggestions.firstOrNull { it.reason == WorkerFilter.Reason.PRICE }
        assertNotNull("the price ceiling is the thing to relax", price)
        assertEquals("dropping the ceiling shows everyone", workers.size, price!!.wouldShow)
    }

    @Test
    fun `suggestions are ordered by how much they would help`() {
        // A combination where dropping EITHER of two constraints helps, so the ordering is a real claim:
        // verified-only plus a 7,000 ceiling. Dropping the ceiling shows 5 verified workers; including the
        // unverified one shows 1. The ordering must put the bigger win first.
        val explanation = WorkerFilter.explainEmpty(
            workers,
            WorkerFilter.Criteria(verifiedOnly = true, maxHourlyRate = 7_000.0)
        )
        assertNotNull(explanation)
        val counts = explanation!!.suggestions.map { it.wouldShow }
        assertTrue("this case must produce at least two suggestions to be worth ordering", counts.size >= 2)
        assertEquals("largest win first", counts, counts.sortedDescending())
        assertEquals("the price ceiling is the bigger win", 5, counts.first())
    }

    @Test
    fun `nothing in this area is distinguished from a filter that is too narrow`() {
        // The honest message differs: one says "we do not cover there yet", the other says "widen your
        // filter". Blaming the person's area on their filter, or the reverse, is how an empty state lies.
        val explanation = WorkerFilter.explainEmpty(workers, WorkerFilter.Criteria(district = "Gulu"))
        assertNotNull(explanation)
        assertEquals(WorkerFilter.EmptyCause.NOTHING_IN_THIS_AREA, explanation!!.cause)
    }

    @Test
    fun `no availability now is distinguished from no workers`() {
        val couple = listOf(provider("off1", activated = false), provider("off2", activated = false))
        val explanation = WorkerFilter.explainEmpty(couple, WorkerFilter.Criteria(availableNowOnly = true))
        assertNotNull(explanation)
        assertEquals(WorkerFilter.EmptyCause.NONE_AVAILABLE_NOW, explanation!!.cause)
    }

    @Test
    fun `a combination where no single change helps is described as such rather than offering a lie`() {
        // Every suggestion must be one that ACTUALLY produces results. With a category that matches nobody,
        // dropping the price ceiling changes nothing, so it must not be suggested.
        val explanation = WorkerFilter.explainEmpty(
            workers,
            WorkerFilter.Criteria(category = "Astronaut", maxHourlyRate = 1_000.0)
        )
        assertNotNull(explanation)
        // Dropping the ceiling alone still matches nobody (the category is the other blocker), so there is no
        // single change worth offering and the list must be EMPTY rather than full of suggestions that lead
        // nowhere. The screen says "several filters are hiding everyone" for exactly this case.
        assertEquals(
            "no single relaxation would help, so none is offered",
            WorkerFilter.EmptyCause.COMBINATION_TOO_NARROW,
            explanation!!.cause
        )
        assertTrue(
            "a suggestion that would show nobody is a lie",
            explanation.suggestions.all { it.wouldShow > 0 }
        )
    }

    @Test
    fun `no explanation ever proposes a worker who does not exist`() {
        // The brief forbids fake results. Every count offered back is a real subset of the real list.
        //
        // 5.0 is the highest rating on this list and one worker holds it, so 4.99 would have MATCHED that
        // worker and `explainEmpty` would correctly return null -- my first version used 4.99 and asserted
        // non-null, which is the assertion failing rather than the engine. Above the maximum is the value
        // that excludes everybody.
        val explanation = WorkerFilter.explainEmpty(workers, WorkerFilter.Criteria(minRating = 5.01))
        assertNotNull(explanation)
        for (suggestion in explanation!!.suggestions) {
            assertTrue(suggestion.wouldShow in 1..workers.size)
        }
    }
}
