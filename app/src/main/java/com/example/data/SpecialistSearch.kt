package com.example.data

import com.example.data.db.ServiceTaxonomyCatalog
import com.example.data.db.ServiceProviderEntity

/**
 * T11: "find a specialist" search.
 *
 * The dashboard had no search bar at all (OBS-008), which meant value proposition #1 -- *find
 * trusted specialists near you* -- was unreachable from the first screen. A modal search existed
 * behind an icon, but the primary surface offered only seven category chips.
 *
 * This object holds the matching rules so they can be tested without a Compose harness, which
 * matters here because there is no device in this environment.
 *
 * ## What a query may match
 *
 * A resident types a need, not a field. So a query matches a provider when it appears in, or
 * resolves against, any of:
 *
 *   1. the provider's name (partial, case-insensitive)
 *   2. the provider's tagline/bio (partial)
 *   3. the provider's main service category or skill family (exact after canonicalisation)
 *   4. any service name in the 125-service catalogue that the query resolves to, mapped back to the
 *      provider's category or family
 *   5. the provider's district (partial)
 *
 * Point 4 is the one that makes the feature useful: typing "leak" or "socket" should find a plumber
 * or an electrician even though neither word appears in a provider's stored category.
 */
object SpecialistSearch {

    /** Minimum characters before a query is applied, so a single keystroke does not re-filter. */
    const val MIN_QUERY_LENGTH = 2

    /**
     * Returns the providers matching [query], preserving the input order (the caller has already
     * sorted by distance/rating).
     *
     * An empty or too-short query returns [providers] unchanged rather than an empty list: clearing
     * the search box must show everything, not nothing.
     */
    fun search(providers: List<ServiceProviderEntity>, query: String): List<ServiceProviderEntity> {
        val q = query.trim()
        if (q.length < MIN_QUERY_LENGTH) return providers

        // Expand the query through the catalogue first: "leak" -> Pipe Leak & Burst Repair ->
        // family Plumbing -> category Construction.
        val matchedServices = ServiceTaxonomyCatalog.services.filter {
            it.name.contains(q, ignoreCase = true) ||
                it.skillFamily.contains(q, ignoreCase = true)
        }
        val impliedFamilies = matchedServices.map { it.skillFamily }.toSet()
        val impliedCategories = matchedServices.map { it.category }.toSet()

        val queryCategory = ServiceTaxonomyCatalog.resolveCategory(q)
        val queryFamily = ServiceTaxonomyCatalog.resolveFamily(q)

        return providers.filter { provider ->
            val haystack = listOfNotNull(
                provider.name,
                provider.tagline,
                provider.bio,
                provider.category,
                provider.neighborhood
            ).joinToString(" ")
            if (haystack.contains(q, ignoreCase = true)) return@filter true

            val providerCategory = ServiceTaxonomyCatalog.resolveCategory(provider.category)
            val providerFamily = ServiceTaxonomyCatalog.resolveFamily(provider.category)

            when {
                queryCategory != null && providerCategory == queryCategory -> true
                queryFamily != null && (providerFamily == queryFamily || impliedFamilies.contains(providerFamily)) -> true
                impliedFamilies.isNotEmpty() && providerFamily in impliedFamilies -> true
                impliedCategories.isNotEmpty() && providerCategory in impliedCategories -> true
                else -> false
            }
        }
    }

    /**
     * True when [query] is long enough to run. Exposed so the UI can show the "keep typing" hint
     * instead of an empty results list, which reads as "nothing exists".
     */
    fun isActive(query: String): Boolean = query.trim().length >= MIN_QUERY_LENGTH

    /**
     * A human-readable explanation of why a result matched, for the result row. Returns null when
     * the match is a plain text hit that needs no explanation.
     */
    fun matchReason(query: String, provider: ServiceProviderEntity): String? {
        val q = query.trim()
        if (q.isEmpty()) return null
        val category = ServiceTaxonomyCatalog.resolveCategory(provider.category) ?: return null
        val family = ServiceTaxonomyCatalog.resolveFamily(provider.category) ?: return null
        val implied = ServiceTaxonomyCatalog.services.filter {
            it.name.contains(q, ignoreCase = true) || it.skillFamily.contains(q, ignoreCase = true)
        }
        return when {
            implied.any { it.skillFamily == family } -> family
            ServiceTaxonomyCatalog.resolveCategory(q) == category -> category
            else -> null
        }
    }
}
