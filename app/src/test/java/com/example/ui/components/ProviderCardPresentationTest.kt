package com.example.ui.components

import com.example.data.db.ServiceProviderEntity
import com.example.data.remote.FirebaseService
import com.example.data.remote.WorkerPerformanceCardState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProviderCardPresentationTest {

    private fun provider(
        name: String = "Amina Nansubuga",
        category: String = "Plumbing",
        skillsCsv: String = "",
        priceMinor: Long? = null
    ) = ServiceProviderEntity(
        id = "worker-uid",
        name = name,
        tagline = "untrusted free-form tagline",
        category = category,
        neighborhood = "Nakawa",
        residenceYears = 4,
        hourlyRateMinor = priceMinor,
        // Deliberately implausible legacy catalogue claims: the presenter must not use these as evidence.
        distanceMiles = 0.2,
        rating = 5.0,
        completedJobsCount = 999,
        avgResponseTime = "instant",
        isVerifiedResident = true,
        isBackgroundChecked = true,
        bio = "",
        skillsCsv = skillsCsv,
        latitude = 37.77,
        longitude = -122.42,
        endorsementsCount = 400,
        kycStatus = "APPROVED",
        isActivated = true
    )

    private fun performance(
        completed: Int = 0,
        ratingAverage: Double? = null,
        ratingCount: Int = 0,
        scope: String = "every decided job"
    ) = FirebaseService.WorkerPerformance(
        completed = completed,
        cancelledByWorker = 0,
        cancelledByCustomer = 0,
        completionShown = false,
        completionPercent = null,
        completionNote = "",
        ratingAverage = ratingAverage,
        ratingCount = ratingCount,
        isNew = ratingCount == 0,
        scope = scope
    )

    @Test
    fun `legacy catalogue claims do not become verification distance rating jobs or availability`() {
        val shown = ProviderCardPresenter.present(
            provider = provider(),
            performanceState = WorkerPerformanceCardState.Loading
        )

        assertEquals("Amina Nansubuga", shown.displayName)
        assertEquals("AN", shown.avatarInitials)
        assertNull("no server verification evidence was supplied", shown.identityVerified)
        assertNull("stored catalogue distance is not a computed display distance", shown.distanceMiles)
        assertNull("activation is not a live availability result", shown.availableNow)
        assertEquals(ProviderCardPresentation.Rating.State.LOADING, shown.rating.state)
        assertEquals(ProviderCardPresentation.CompletedJobs.State.LOADING, shown.completedJobs.state)
    }

    @Test
    fun `a published canonical service or skill family is resolved from the taxonomy`() {
        assertEquals(
            "Domestic Electrical Wiring",
            ProviderCardPresenter.resolveCanonicalMainSkill(
                provider(category = "free text", skillsCsv = "srv_001,not a service")
            )
        )
        assertEquals(
            "Plumbing",
            ProviderCardPresenter.resolveCanonicalMainSkill(provider(category = "Plumbing"))
        )
        assertNull(
            "free-form marketing copy is not echoed as a taxonomy skill",
            ProviderCardPresenter.resolveCanonicalMainSkill(
                provider(category = "Any trade you need", skillsCsv = "Best worker in town")
            )
        )
    }

    @Test
    fun `fewer than five real reviews are labelled new and do not show an average`() {
        for (count in 0 until ProviderCardPresenter.MIN_REVIEWS_TO_SHOW_AVERAGE) {
            val shown = ProviderCardPresenter.present(
                provider = provider(),
                performanceState = WorkerPerformanceCardState.Loaded(
                    performance(ratingAverage = 5.0, ratingCount = count)
                )
            )
            assertEquals("review count $count", ProviderCardPresentation.Rating.State.NEW, shown.rating.state)
            assertNull("review count $count must not show an average", shown.rating.average)
            assertEquals(count, shown.rating.reviewCount)
        }
    }

    @Test
    fun `at least five real reviews may show only the server aggregate`() {
        val shown = ProviderCardPresenter.present(
            provider = provider(),
            performanceState = WorkerPerformanceCardState.Loaded(
                performance(ratingAverage = 4.6, ratingCount = 5)
            )
        )

        assertEquals(ProviderCardPresentation.Rating.State.RATED, shown.rating.state)
        assertEquals(4.6, shown.rating.average!!, 0.0)
        assertEquals(5, shown.rating.reviewCount)
    }

    @Test
    fun `zero completed jobs is a valid server count`() {
        val shown = ProviderCardPresenter.present(
            provider = provider(),
            performanceState = WorkerPerformanceCardState.Loaded(performance(completed = 0))
        )

        assertEquals(ProviderCardPresentation.CompletedJobs.State.EXACT, shown.completedJobs.state)
        assertEquals(0, shown.completedJobs.count)
    }

    @Test
    fun `bounded performance sample is not presented as an exact total`() {
        val shown = ProviderCardPresenter.present(
            provider = provider(),
            performanceState = WorkerPerformanceCardState.Loaded(
                performance(completed = 17, scope = "a sample of up to 500 decided jobs")
            )
        )

        assertEquals(ProviderCardPresentation.CompletedJobs.State.BOUNDED_SAMPLE, shown.completedJobs.state)
        assertEquals(17, shown.completedJobs.count)
    }

    @Test
    fun `unknown completion scope cannot turn a sample into an exact total`() {
        val shown = ProviderCardPresenter.present(
            provider = provider(),
            performanceState = WorkerPerformanceCardState.Loaded(
                performance(completed = 17, scope = "all jobs in a query")
            )
        )

        assertEquals(ProviderCardPresentation.CompletedJobs.State.UNAVAILABLE, shown.completedJobs.state)
        assertNull(shown.completedJobs.count)
    }

    @Test
    fun `failed performance read is unavailable rather than zero or no reviews`() {
        val shown = ProviderCardPresenter.present(
            provider = provider(),
            performanceState = WorkerPerformanceCardState.Unavailable
        )

        assertEquals(ProviderCardPresentation.Rating.State.UNAVAILABLE, shown.rating.state)
        assertEquals(ProviderCardPresentation.CompletedJobs.State.UNAVAILABLE, shown.completedJobs.state)
    }

    @Test
    fun `invalid distance and cached rate are omitted unless a published offer is supplied`() {
        val legacyOnly = ProviderCardPresenter.present(
            provider = provider(priceMinor = 2_500_000L),
            performanceState = WorkerPerformanceCardState.Unavailable,
            distanceMiles = Double.NaN,
            identityVerified = false,
            availableNow = false
        )
        assertNull(legacyOnly.distanceMiles)
        assertNull("a cached local rate is not a published offer", legacyOnly.startingPriceMinor)
        assertFalse(legacyOnly.identityVerified!!)
        assertFalse(legacyOnly.availableNow!!)

        val publishedOffer = ProviderCardPresenter.present(
            provider = provider(priceMinor = 2_500_000L),
            performanceState = WorkerPerformanceCardState.Unavailable,
            distanceMiles = 1.25,
            publishedStartingPriceMinor = 2_500_000L
        )
        assertEquals(1.25, publishedOffer.distanceMiles!!, 0.0)
        assertEquals(2_500_000L, publishedOffer.startingPriceMinor)
        assertTrue(publishedOffer.identityVerified == null)
    }

    @Test
    fun `blank names do not receive invented initials`() {
        assertNull(ProviderCardPresenter.initials("   "))
        assertEquals("A", ProviderCardPresenter.initials("Amina"))
        assertEquals("AN", ProviderCardPresenter.initials(" Amina Nansubuga "))
    }
}
