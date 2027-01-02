package com.example.util

/**
 * F-8.1: "Current Location" is a UI placeholder, not a place.
 *
 * `FilterState.district` starts as the literal `"Current Location"`, meaning "we have not resolved
 * one yet". It was handed straight to `addJobPost`, so a resident who never granted GPS and never
 * picked a manual district persisted a job whose district was that phrase. Provider matching is an
 * equality on the district name, so such a job reached nobody -- and because the value was stored,
 * not computed, correcting it later meant editing the row.
 *
 * This is the single predicate for "is this a usable district name". It is deliberately strict:
 * a job that cannot be routed is worse than a job that is refused with a reason, because the
 * resident at least learns about the second one.
 */
object DistrictVocabulary {

    /** Values that look like a district to a screen but name no place a worker can be in. */
    private val PLACEHOLDERS = setOf(
        "current location",
        "currentlocation",
        "locating",
        "unknown",
        "n/a",
        "na",
        "none",
        "null",
        "-"
    )

    fun isReal(district: String?): Boolean {
        val trimmed = district?.trim().orEmpty()
        if (trimmed.isEmpty()) return false
        return trimmed.lowercase() !in PLACEHOLDERS
    }

    /**
     * OBS-001: the account drawer rendered "$district District" over a value that already ended in
     * "District", producing "Nakawa District District" on a real device.
     *
     * The register's own names ("Nakawa Division", "Kampala", "Wakiso") never carry a trailing
     * "District" — that word is a classifier the UI adds when it wants to be explicit. So the rule
     * is: add the classifier only when the name does not already contain it, and never double it.
     *
     * Use this for every place that renders a place name with a type word. Do not interpolate
     * "$name District" anywhere else.
     */
    fun displayName(district: String?): String {
        // `canonical` strips every trailing "district" (any case, any number of them), so re-adding
        // one classifier cannot produce "Wakiso District District" or "Wakiso district" -- the two
        // ways this used to render wrong. It also collapses the whitespace in "Wakiso  District".
        val name = canonical(district)
        if (name.isEmpty()) return ""
        // Ten of the register's 146 district-tier names already carry their own classifier -- the
        // cities: "Arua City", "Gulu City", "Mbarara City" and seven more. Appending "District" to
        // those yields "Arua City District", which names nothing. The classifier is a type word, and
        // a name that already ends in one is complete.
        return if (endsWithPlaceType(name)) name else "$name District"
    }

    /** Place-type words that terminate a register name, so no classifier should be appended. */
    private val PLACE_TYPE_TAILS =
        listOf("District", "City", "Division", "Municipality", "County", "Town", "Subcounty")

    private fun endsWithPlaceType(name: String): Boolean =
        PLACE_TYPE_TAILS.any { tail ->
            name.endsWith(tail, ignoreCase = true) &&
                (name.length == tail.length || name[name.length - tail.length - 1].isWhitespace())
        }

    /**
     * Normalises a stored district value so that legacy rows written before the fix ("Kampala
     * District", "Nakawa District District") compare equal to register names ("Kampala", "Nakawa
     * Division"). This is the tolerant reader that keeps old rows usable without a migration.
     */
    fun canonical(district: String?): String {
        var name = district?.trim().orEmpty()
        // collapse repeated trailing classifiers: "Nakawa District District" -> "Nakawa"
        while (true) {
            val stripped = name.replace(Regex("(?i)\\s+district$"), "").trim()
            if (stripped == name || stripped.isEmpty()) break
            name = stripped
        }
        return name
    }
}
