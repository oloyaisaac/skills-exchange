package com.example.ui.components

import com.example.data.db.ServiceProviderEntity
import com.example.data.db.ServiceTaxonomyCatalog
import com.example.data.remote.WorkerPerformanceCardState
import java.util.Locale

/** Presentation-only evidence for the nine facts required on every provider card. */
data class ProviderCardPresentation(
    val displayName: String,
    val avatarInitials: String?,
    val mainSkill: String?,
    /** Null means no server-confirmed verification result is available to this surface. */
    val identityVerified: Boolean?,
    /** Only a computed, finite distance may be supplied; null is an honest absence. */
    val distanceMiles: Double?,
    val rating: Rating,
    val completedJobs: CompletedJobs,
    /** Null means current, server-confirmed availability is not available to this surface. */
    val availableNow: Boolean?,
    /** A published positive price; null/zero/negative values are not displayed as a price. */
    val startingPriceMinor: Long?
) {
    data class Rating(
        val state: State,
        val average: Double? = null,
        val reviewCount: Int? = null
    ) {
        enum class State { LOADING, UNAVAILABLE, NEW, RATED }
    }

    data class CompletedJobs(
        val state: State,
        val count: Int? = null
    ) {
        enum class State { LOADING, UNAVAILABLE, EXACT, BOUNDED_SAMPLE }
    }
}

/** Pure projection so trust-sensitive display choices can be tested without Compose. */
object ProviderCardPresenter {
    /** Below five reviews, do not make a star average look established. */
    const val MIN_REVIEWS_TO_SHOW_AVERAGE = 5

    fun present(
        provider: ServiceProviderEntity,
        performanceState: WorkerPerformanceCardState?,
        distanceMiles: Double? = null,
        identityVerified: Boolean? = null,
        availableNow: Boolean? = null,
        publishedStartingPriceMinor: Long? = null
    ): ProviderCardPresentation {
        val performance = (performanceState as? WorkerPerformanceCardState.Loaded)?.performance
        val cardRequestIsLoading = performanceState == null || performanceState is WorkerPerformanceCardState.Loading

        val rating = when {
            cardRequestIsLoading -> ProviderCardPresentation.Rating(
                state = ProviderCardPresentation.Rating.State.LOADING
            )
            performance == null -> ProviderCardPresentation.Rating(
                state = ProviderCardPresentation.Rating.State.UNAVAILABLE
            )
            performance.ratingCount < 0 -> ProviderCardPresentation.Rating(
                state = ProviderCardPresentation.Rating.State.UNAVAILABLE
            )
            performance.ratingCount < MIN_REVIEWS_TO_SHOW_AVERAGE -> ProviderCardPresentation.Rating(
                state = ProviderCardPresentation.Rating.State.NEW,
                reviewCount = performance.ratingCount
            )
            performance.ratingAverage == null ||
                !performance.ratingAverage.isFinite() ||
                performance.ratingAverage !in 1.0..5.0 -> ProviderCardPresentation.Rating(
                state = ProviderCardPresentation.Rating.State.UNAVAILABLE,
                reviewCount = performance.ratingCount
            )
            else -> ProviderCardPresentation.Rating(
                state = ProviderCardPresentation.Rating.State.RATED,
                average = performance.ratingAverage,
                reviewCount = performance.ratingCount
            )
        }

        val completedJobs = when {
            cardRequestIsLoading -> ProviderCardPresentation.CompletedJobs(
                state = ProviderCardPresentation.CompletedJobs.State.LOADING
            )
            performance == null || performance.completed < 0 -> ProviderCardPresentation.CompletedJobs(
                state = ProviderCardPresentation.CompletedJobs.State.UNAVAILABLE
            )
            performance.scope == "every decided job" -> ProviderCardPresentation.CompletedJobs(
                state = ProviderCardPresentation.CompletedJobs.State.EXACT,
                count = performance.completed
            )
            performance.scope == "a sample of up to 500 decided jobs" ->
                ProviderCardPresentation.CompletedJobs(
                    state = ProviderCardPresentation.CompletedJobs.State.BOUNDED_SAMPLE,
                    count = performance.completed
                )
            else -> ProviderCardPresentation.CompletedJobs(
                state = ProviderCardPresentation.CompletedJobs.State.UNAVAILABLE
            )
        }

        return ProviderCardPresentation(
            displayName = provider.name.trim().ifEmpty { "" },
            avatarInitials = initials(provider.name),
            mainSkill = resolveCanonicalMainSkill(provider),
            identityVerified = identityVerified,
            distanceMiles = distanceMiles?.takeIf { it.isFinite() && it >= 0.0 },
            rating = rating,
            completedJobs = completedJobs,
            availableNow = availableNow,
            startingPriceMinor = publishedStartingPriceMinor?.takeIf { it > 0L }
        )
    }

    /** Never echoes arbitrary profile text as the catalogued main skill. */
    fun resolveCanonicalMainSkill(provider: ServiceProviderEntity): String? {
        val candidates = provider.skillsCsv
            .split(',')
            .map { it.trim() }
            .filter { it.isNotEmpty() } + provider.category.trim()

        for (candidate in candidates) {
            ServiceTaxonomyCatalog.findService(candidate)?.let { return it.name }
            ServiceTaxonomyCatalog.resolveFamily(candidate)?.let { return it }
        }
        return null
    }

    /** Initials are the real-name fallback when a profile photo is absent or not public. */
    fun initials(name: String): String? {
        val words = name.trim().split(Regex("\\s+")).filter(String::isNotBlank)
        if (words.isEmpty()) return null
        val first = words.first().firstOrNull()?.toString() ?: return null
        val second = words.last().firstOrNull()?.toString()
            ?.takeIf { words.size > 1 }
        return (first + second.orEmpty()).uppercase(Locale.ROOT)
    }
}
