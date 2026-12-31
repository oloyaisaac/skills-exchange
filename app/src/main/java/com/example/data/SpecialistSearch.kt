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
        return providers.filter { matches(it, q) }
    }

    /**
     * True when [provider] is a result for [query].
     *
     * [search] delegates here so the feed and the tests cannot diverge: the ViewModel filters its
     * provider list one row at a time as it is already iterating, and both callers must apply the
     * same rules.
     */
    fun matches(provider: ServiceProviderEntity, query: String): Boolean {
        val q = query.trim()
        // An inactive query matches everything. Callers that have already checked `isActive` pay
        // only for this comparison.
        if (q.length < MIN_QUERY_LENGTH) return true

        // Expand the query through the catalogue first: "leak" -> Pipe Leak & Burst Repair ->
        // family Plumbing -> category Construction.
        val matchedServices = ServiceTaxonomyCatalog.services.filter {
            it.name.contains(q, ignoreCase = true) ||
                it.skillFamily.contains(q, ignoreCase = true)
        }
        val impliedFamilies = matchedServices.map { it.skillFamily }.toSet()

        // An exact catalogue word is intent, not a hint. "Construction" names a category, so the
        // resident wants construction providers -- not the cleaning company whose catalogue entry
        // happens to be called "Post-Construction Cleanup". Likewise "Plumbing" names a family, so
        // the resident wants plumbers, not every trade in Construction.
        //
        // Before this, a family query was promoted to its category (`resolveCategory("Plumbing")`
        // is "Construction"), so searching "Plumbing" returned electricians and carpenters too --
        // the search box answered a different question than the one typed.
        val exactCategory = ServiceTaxonomyCatalog.categories
            .firstOrNull { it.equals(q, ignoreCase = true) }
        val exactFamily = ServiceTaxonomyCatalog.families
            .firstOrNull { it.equals(q, ignoreCase = true) }

        val haystack = listOfNotNull(
            provider.name,
            provider.tagline,
            provider.bio,
            provider.category,
            provider.neighborhood
        ).joinToString(" ")
        if (haystack.contains(q, ignoreCase = true)) return true

        val providerCategory = ServiceTaxonomyCatalog.resolveCategory(provider.category)
        val providerFamily = ServiceTaxonomyCatalog.resolveFamily(provider.category)

        return when {
            // 1. The query is exactly a category: match on category, nothing else.
            exactCategory != null -> providerCategory == exactCategory
            // 2. The query is exactly a family: match on family, nothing else.
            exactFamily != null -> providerFamily == exactFamily
            // 3. Otherwise the query reached the catalogue through a service name or a partial
            //    family name, so match the families it resolves to.
            //
            //    There is deliberately no "fall back to the category" branch here. Every
            //    catalogue service has a family, so whenever this set is non-empty the family is
            //    already the finer answer, and widening it to the category reintroduces the
            //    over-match this code exists to avoid: "lawn" reaches the Gardening family,
            //    Gardening sits under Cleaning, and the category fallback made a house cleaner
            //    a result for a lawn-mowing search.
            else -> impliedFamilies.contains(providerFamily)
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
