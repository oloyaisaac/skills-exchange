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
}
