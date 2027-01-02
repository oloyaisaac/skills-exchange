package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * MATCH-003: the client half of availability.
 *
 * The backend decides whether a worker is dispatchable and refuses a publish that contradicts
 * consent. What is tested here is the decision to publish *at all* -- the part buried in a lifecycle-
 * aware coroutine on a real device, where a wrong branch means a worker is silently never contacted
 * or a position outlives the consent that justified it.
 */
class AvailabilityPublishingTest {

    private val ready = LocationCapability(
        permissionGranted = true,
        previouslyGranted = true,
        servicesEnabled = true
    )

    private fun capability(
        permissionGranted: Boolean = true,
        previouslyGranted: Boolean = false,
        servicesEnabled: Boolean = true
    ) = LocationCapability(permissionGranted, previouslyGranted, servicesEnabled)

    // ---- consent comes first -------------------------------------------------------------

    @Test
    fun `a worker who turned availability off is not tracked at all`() {
        assertEquals(
            AvailabilityTick.Stop,
            AvailabilityPublishing.nextTick(
                wantsAvailable = false,
                capability = ready,
                nowMs = 1_000_000,
                lastPublishAtMs = null,
                hasUsableFix = true
            )
        )
    }

    @Test
    fun `being off beats a revoked permission -- no report is sent for a worker who is off`() {
        // Reporting a block for someone who is not available would write availabilityBlockedReason
        // for a worker who never asked to be available, which is noise the worker cannot act on.
        assertEquals(
            AvailabilityTick.Stop,
            AvailabilityPublishing.nextTick(
                wantsAvailable = false,
                capability = capability(permissionGranted = false, previouslyGranted = true),
                nowMs = 1_000_000,
                lastPublishAtMs = null,
                hasUsableFix = true
            )
        )
    }

    // ---- the three device failures are distinct ------------------------------------------

    @Test
    fun `a revoked permission is reported as revoked, not as denied`() {
        assertEquals(
            AvailabilityTick.ReportBlocked(AvailabilityBlockReason.PERMISSION_REVOKED),
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = capability(permissionGranted = false, previouslyGranted = true),
                nowMs = 1_000_000,
                lastPublishAtMs = null,
                hasUsableFix = true
            )
        )
    }

    @Test
    fun `a never-granted permission is reported as denied`() {
        assertEquals(
            AvailabilityTick.ReportBlocked(AvailabilityBlockReason.PERMISSION_DENIED),
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = capability(permissionGranted = false, previouslyGranted = false),
                nowMs = 1_000_000,
                lastPublishAtMs = null,
                hasUsableFix = true
            )
        )
    }

    @Test
    fun `location services off is reported as services off, not as a permission problem`() {
        assertEquals(
            AvailabilityTick.ReportBlocked(AvailabilityBlockReason.SERVICES_OFF),
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = capability(servicesEnabled = false),
                nowMs = 1_000_000,
                lastPublishAtMs = null,
                hasUsableFix = true
            )
        )
    }

    @Test
    fun `a device that can produce a fix but did not is reported as insufficient settings`() {
        assertEquals(
            AvailabilityTick.ReportBlocked(AvailabilityBlockReason.SETTINGS_INSUFFICIENT),
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = ready,
                nowMs = 1_000_000,
                lastPublishAtMs = null,
                hasUsableFix = false
            )
        )
    }

    // ---- publishing cadence --------------------------------------------------------------

    @Test
    fun `a first publish is requested when nothing has been published`() {
        assertEquals(
            AvailabilityTick.RequestFix,
            AvailabilityPublishing.nextTick(true, ready, 1_000_000, null, true)
        )
    }

    @Test
    fun `a fix published a moment ago is not re-requested`() {
        assertEquals(
            AvailabilityTick.Idle,
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = ready,
                nowMs = 1_000_000,
                lastPublishAtMs = 1_000_000 - 1_000,
                hasUsableFix = true
            )
        )
    }

    @Test
    fun `a fix at the interval boundary is refreshed`() {
        val interval = AvailabilityPublishing.PUBLISH_INTERVAL_MS
        assertEquals(
            AvailabilityTick.RequestFix,
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = ready,
                nowMs = 1_000_000,
                lastPublishAtMs = 1_000_000 - interval,
                hasUsableFix = true
            )
        )
        assertEquals(
            AvailabilityTick.Idle,
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = ready,
                nowMs = 1_000_000,
                lastPublishAtMs = 1_000_000 - (interval - 1),
                hasUsableFix = true
            )
        )
    }

    @Test
    fun `a clock that moved backwards does not make a fix permanently fresh`() {
        // Timezone change or a manual clock edit: `now` before `lastPublishAt`. Treating the negative
        // elapsed as "recently published" would freeze the worker's position until the clock caught
        // up -- they would look available at a place they left hours ago.
        assertEquals(
            AvailabilityTick.RequestFix,
            AvailabilityPublishing.nextTick(
                wantsAvailable = true,
                capability = ready,
                nowMs = 1_000_000,
                lastPublishAtMs = 1_000_000 + 60_000,
                hasUsableFix = true
            )
        )
    }

    // ---- the toggle ---------------------------------------------------------------------

    @Test
    fun `availability cannot be switched on without a usable location`() {
        assertTrue(AvailabilityPublishing.canEnable(ready))
        assertFalse(AvailabilityPublishing.canEnable(capability(permissionGranted = false)))
        assertFalse(AvailabilityPublishing.canEnable(capability(servicesEnabled = false)))
    }

    @Test
    fun `temporary unavailability durations are finite and capped at seven days`() {
        assertTrue(AvailabilityPublishing.isValidTemporaryUnavailabilityDuration(1))
        assertTrue(AvailabilityPublishing.isValidTemporaryUnavailabilityDuration(AvailabilityPublishing.MAX_TEMPORARY_UNAVAILABILITY_MS))
        assertFalse(AvailabilityPublishing.isValidTemporaryUnavailabilityDuration(0))
        assertFalse(AvailabilityPublishing.isValidTemporaryUnavailabilityDuration(-1))
        assertFalse(AvailabilityPublishing.isValidTemporaryUnavailabilityDuration(AvailabilityPublishing.MAX_TEMPORARY_UNAVAILABILITY_MS + 1))
    }

    @Test
    fun `a temporary pause expires at its server end instant`() {
        val until = 5_000_000L
        assertTrue(AvailabilityPublishing.isTemporaryPauseActive(until, until - 1))
        assertFalse(AvailabilityPublishing.isTemporaryPauseActive(until, until))
        assertFalse(AvailabilityPublishing.isTemporaryPauseActive(until, until + 1))
        assertFalse(AvailabilityPublishing.isTemporaryPauseActive(null, until))
    }

    @Test
    fun `the loop keeps ticking only while the worker wants to be available`() {
        assertTrue(AvailabilityPublishing.shouldKeepTicking(true))
        assertFalse(AvailabilityPublishing.shouldKeepTicking(false))
    }

    // ---- the wire vocabulary ------------------------------------------------------------

    @Test
    fun `every block reason has a distinct wire value`() {
        val values = AvailabilityBlockReason.entries.map { it.wireValue }
        assertEquals("distinct wire values", values.size, values.toSet().size)
        assertTrue(values.none { it.isBlank() })
        // These are the CALLABLE's vocabulary, not the reasons it stores. Sending the `LOCATION_*`
        // form is rejected with invalid-argument while the position stays on the row -- the exact
        // bug this assertion exists to make impossible to reintroduce.
        assertTrue(
            "no reason may be sent in the stored LOCATION_* form",
            values.none { it.startsWith("LOCATION_") }
        )
    }

    @Test
    fun `the wire values are exactly the ones the callable accepts`() {
        // Pinned here as well as cross-checked against the server source by
        // scripts/check_cross_language_vocab.mjs; this list catches an accidental rename in a Kotlin
        // build even when the guard has not run. The names on the left are this app's entry names --
        // SERVICES_OFF maps to PROVIDER_DISABLED because that is the word the backend uses for a
        // device whose location providers are all off.
        assertEquals(
            listOf(
                "PERMISSION_DENIED",
                "PERMISSION_REVOKED",
                "PROVIDER_DISABLED",
                "SETTINGS_INSUFFICIENT"
            ),
            AvailabilityBlockReason.entries.map { it.wireValue }.sorted()
        )
    }
}
