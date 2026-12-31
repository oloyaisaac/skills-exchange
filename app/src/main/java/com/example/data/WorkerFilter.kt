package com.example.data

import com.example.data.db.ServiceProviderEntity
import com.example.util.Money

/**
 * Requirement 41: pure predicates and explanations for provider discovery.
 *
 * The production browse path currently supplies taxonomy category and cached district criteria only. The
 * Room feed is not a current public directory; its legacy KYC gate and district field are not proof of
 * current approval or proximity. Rate, verification, availability, rating and completion criteria remain
 * in this legacy utility for isolated tests, but production must not activate them until an authorized,
 * fresh public projection exists for each fact.
 *
 * Keeping predicates outside Compose makes their behavior testable on the JVM. Empty-state explanations are
 * computed by re-running the same predicate with one constraint relaxed; callers must pass the candidate list
 * that corresponds to the displayed result and must not describe an empty local cache as global coverage.
 */
object WorkerFilter {

    /**
     * The filter the person has set.
     *
     * Every field is nullable and null means "no constraint", so an empty filter returns everything. This
     * is deliberate: a filter that defaults to a constraint hides workers without saying so.
     */
    data class Criteria(
        val category: String? = null,
        val district: String? = null,
        val verifiedOnly: Boolean = false,
        val availableNowOnly: Boolean = false,
        val minRating: Double? = null,
        val maxHourlyRate: Double? = null,
        val minCompletedJobs: Int? = null,
        val sort: Sort = Sort.RELEVANCE
    ) {
        /** True when nothing is constrained -- the UI uses this to know whether to offer "clear filters". */
        val isEmpty: Boolean
            get() = category == null && district == null && !verifiedOnly && !availableNowOnly &&
                minRating == null && maxHourlyRate == null && minCompletedJobs == null
    }

    enum class Sort {
        /** Stable id order until current public availability and performance evidence can rank providers. */
        RELEVANCE,

        /** Legacy local-field sort; not wired to provider discovery without a current server aggregate. */
        RATING,

        /** Legacy local-field sort; not wired without a published-offer source. */
        PRICE_LOW,

        /** Legacy local-field sort; not wired without a current completion aggregate. */
        EXPERIENCE
    }

    /** Legacy local mirror predicate only; it is not an authoritative public verification result. */
    fun isVerified(provider: ServiceProviderEntity): Boolean = provider.kycStatus == "APPROVED"

    /**
     * Legacy approximation from local activation/KYC mirrors only; it is NOT live availability.
     * Production discovery must use a current public availability projection before enabling this criterion.
     */
    fun isAvailableNow(provider: ServiceProviderEntity): Boolean =
        provider.isActivated && provider.kycStatus == "APPROVED"

    /**
     * How many criteria a single worker fails.
     *
     * Used for TWO things, which is why it returns a count rather than a boolean: to filter, and to answer
     * "what would I have to relax?" when nothing matches. A worker failing exactly one criterion is the
     * evidence that the obvious relaxation would help, and that is what the empty state offers.
     */
    fun failures(provider: ServiceProviderEntity, criteria: Criteria): List<Reason> {
        val out = mutableListOf<Reason>()
        if (criteria.category != null && !provider.category.equals(criteria.category, ignoreCase = true)) {
            out += Reason.CATEGORY
        }
        if (criteria.district != null && !provider.neighborhood.equals(criteria.district, ignoreCase = true)) {
            out += Reason.LOCATION
        }
        if (criteria.verifiedOnly && !isVerified(provider)) out += Reason.UNVERIFIED
        if (criteria.availableNowOnly && !isAvailableNow(provider)) out += Reason.UNAVAILABLE
        if (criteria.minRating != null && provider.rating < criteria.minRating) out += Reason.RATING
        if (criteria.maxHourlyRate != null) {
            val maximumMinor = Money.toMinorUnitsExact(criteria.maxHourlyRate)
            val providerRateMinor = provider.hourlyRateMinor
            if (maximumMinor == null || providerRateMinor == null || providerRateMinor > maximumMinor) {
                out += Reason.PRICE
            }
        }
        if (criteria.minCompletedJobs != null && provider.completedJobsCount < criteria.minCompletedJobs) {
            out += Reason.EXPERIENCE
        }
        return out
    }

    /** The reasons a filter can exclude a worker. One per control, so the UI can explain each. */
    enum class Reason { CATEGORY, LOCATION, UNVERIFIED, UNAVAILABLE, RATING, PRICE, EXPERIENCE }

    fun matches(provider: ServiceProviderEntity, criteria: Criteria): Boolean =
        failures(provider, criteria).isEmpty()

    /**
     * Apply the filter and the sort.
     *
     * The sort is total: ties fall back to id, so the list does not reshuffle between recompositions when
     * two workers have the same rating. A list that reorders itself while a person is reading it is a
     * usability defect that looks like a crash.
     */
    fun apply(providers: List<ServiceProviderEntity>, criteria: Criteria): List<ServiceProviderEntity> {
        val kept = providers.filter { matches(it, criteria) }
        return when (criteria.sort) {
            Sort.RELEVANCE -> kept.sortedBy { it.id }
            Sort.RATING -> kept.sortedWith(
                compareByDescending<ServiceProviderEntity> { it.rating }.thenBy { it.id }
            )
            Sort.PRICE_LOW -> kept.sortedWith(
                compareBy<ServiceProviderEntity> { it.hourlyRateMinor ?: Long.MAX_VALUE }.thenBy { it.id }
            )
            Sort.EXPERIENCE -> kept.sortedWith(
                compareByDescending<ServiceProviderEntity> { it.completedJobsCount }.thenBy { it.id }
            )
        }
    }

    /**
     * Why a filtered list came back empty, and what would actually help.
     *
     * Deliberately computed by RE-RUNNING the filter with each criterion dropped, rather than by guessing
     * from the criteria. The suggestion is therefore a measured fact about these providers, not a generic
     * "try broadening your search": if dropping the price ceiling would find three workers, that is what it
     * says, and if it would find none it does not suggest it.
     *
     * `null` means the result was not empty, so there is nothing to explain.
     */
    fun explainEmpty(
        providers: List<ServiceProviderEntity>,
        criteria: Criteria
    ): EmptyExplanation? {
        if (providers.isEmpty()) return EmptyExplanation(EmptyCause.NO_WORKERS_AT_ALL, emptyList())
        val kept = providers.filter { matches(it, criteria) }
        if (kept.isNotEmpty()) return null

        val suggestions = mutableListOf<Suggestion>()

        // Each relaxation, measured against the real list.
        if (criteria.maxHourlyRate != null) {
            val n = providers.count { matches(it, criteria.copy(maxHourlyRate = null)) }
            if (n > 0) suggestions += Suggestion(Reason.PRICE, n)
        }
        if (criteria.minRating != null) {
            val n = providers.count { matches(it, criteria.copy(minRating = null)) }
            if (n > 0) suggestions += Suggestion(Reason.RATING, n)
        }
        if (criteria.availableNowOnly) {
            val n = providers.count { matches(it, criteria.copy(availableNowOnly = false)) }
            if (n > 0) suggestions += Suggestion(Reason.UNAVAILABLE, n)
        }
        if (criteria.verifiedOnly) {
            val n = providers.count { matches(it, criteria.copy(verifiedOnly = false)) }
            if (n > 0) suggestions += Suggestion(Reason.UNVERIFIED, n)
        }
        if (criteria.minCompletedJobs != null) {
            val n = providers.count { matches(it, criteria.copy(minCompletedJobs = null)) }
            if (n > 0) suggestions += Suggestion(Reason.EXPERIENCE, n)
        }
        if (criteria.district != null) {
            val n = providers.count { matches(it, criteria.copy(district = null)) }
            if (n > 0) suggestions += Suggestion(Reason.LOCATION, n)
        }
        if (criteria.category != null) {
            val n = providers.count { matches(it, criteria.copy(category = null)) }
            if (n > 0) suggestions += Suggestion(Reason.CATEGORY, n)
        }

        // A location-only miss is worth naming separately: it is the one where the person has done nothing
        // wrong and the honest answer is "nobody here yet", which is different from "your budget is too low".
        val cause = when {
            suggestions.isEmpty() -> EmptyCause.COMBINATION_TOO_NARROW
            suggestions.size == providers.size -> EmptyCause.NO_WORKERS_AT_ALL
            criteria.district != null && suggestions.any { it.reason == Reason.LOCATION } &&
                suggestions.size == 1 -> EmptyCause.NOTHING_IN_THIS_AREA
            criteria.availableNowOnly && suggestions.any { it.reason == Reason.UNAVAILABLE } &&
                suggestions.size == 1 -> EmptyCause.NONE_AVAILABLE_NOW
            else -> EmptyCause.FILTERS_TOO_NARROW
        }

        // Most-likely-helpful first: the biggest win for the least loss of intent.
        return EmptyExplanation(cause, suggestions.sortedByDescending { it.wouldShow })
    }

    enum class EmptyCause {
        /** There are no workers on the platform at all -- not a filter problem. */
        NO_WORKERS_AT_ALL,

        /** Nobody in the selected area. Honest answer: the area has no coverage yet. */
        NOTHING_IN_THIS_AREA,

        /** There are workers but none available right now. */
        NONE_AVAILABLE_NOW,

        /** One or more filters exclude everyone, and dropping one would help. */
        FILTERS_TOO_NARROW,

        /** Even dropping any single filter finds nobody, so several have to change at once. */
        COMBINATION_TOO_NARROW
    }

    /** A single relaxation and how many workers it would bring back. */
    data class Suggestion(val reason: Reason, val wouldShow: Int)

    data class EmptyExplanation(val cause: EmptyCause, val suggestions: List<Suggestion>)
}
