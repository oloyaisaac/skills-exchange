package com.example.util

/**
 * MATCH-003: when to publish a location fix, and what to do when the device cannot produce one.
 *
 * The backend decides *whether* a worker is dispatchable (`setWorkerAvailability` is a callable and
 * the provider row is not client-writable). This object decides only the client half: given whether
 * the worker wants to be available, what the phone can currently do, and how old the last fix is,
 * what should the loop do on this tick?
 *
 * It is a pure function on purpose. The publisher loop runs on a real device where a wrong decision
 * means a worker is silently not dispatchable -- or, worse, still holds a position after withdrawing
 * consent -- and neither of those is observable from a JVM test once it is buried in a lifecycle-
 * aware coroutine. Keeping the decision here makes every branch testable without a device.
 *
 * The three failure modes this exists to prevent:
 *   1. **Publishing while unavailable.** A worker who turned availability off must not have a fresh
 *      `lastLocationAt`; the dispatcher treats a fresh fix as "reachable now".
 *   2. **Staying available with no fix.** Appearing available with no position means the dispatcher
 *      spends its radius budget on a worker it cannot rank or contact.
 *   3. **Leaving a stale position behind after permission is withdrawn.** The server erases the
 *      coordinates on revocation, but only if it is told; a client that quietly stops ticking leaves
 *      the row looking current until it ages out.
 */
sealed interface AvailabilityTick {
    /** Nothing to do this tick: not available, or a fix was published recently enough. */
    data object Idle : AvailabilityTick

    /** Ask the device for a fix and publish it. */
    data object RequestFix : AvailabilityTick

    /**
     * Tell the server the device can no longer produce a fix. The server erases the stored
     * coordinates and marks the worker unavailable for a stated reason.
     */
    data class ReportBlocked(val reason: AvailabilityBlockReason) : AvailabilityTick

    /**
     * Stop ticking without telling the server anything new. Used for states the server already
     * knows about (the worker switched availability off, which the callable handled).
     */
    data object Stop : AvailabilityTick
}

/**
 * Why the device cannot produce a fix, in the vocabulary `reportWorkerLocationFailure` accepts.
 *
 * These are distinct on purpose: `PERMISSION_DENIED` is fixable by the worker tapping allow,
 * `PERMISSION_REVOKED` means it was granted and then withdrawn in settings, and `PROVIDER_DISABLED`
 * is a device setting outside the app. Collapsing them into one "location unavailable" gives a
 * worker advice that does not apply to their situation.
 *
 * **Two vocabularies, deliberately kept apart.** The callable takes THESE values and decides for
 * itself what to store: `failureEffect()` maps each to a `LOCATION_*` reason, erases the position and
 * clears availability. The client must not send the `LOCATION_*` form -- the callable rejects it with
 * `invalid-argument`, and the worker's position would stay on a row they withdrew consent for. An
 * earlier draft of this file sent the stored reason; that is the bug this comment prevents.
 */
enum class AvailabilityBlockReason(val wireValue: String) {
    PERMISSION_DENIED("PERMISSION_DENIED"),
    PERMISSION_REVOKED("PERMISSION_REVOKED"),
    SERVICES_OFF("PROVIDER_DISABLED"),
    SETTINGS_INSUFFICIENT("SETTINGS_INSUFFICIENT"),
}

/** What the device currently knows about its own ability to provide a fix. */
data class LocationCapability(
    val permissionGranted: Boolean,
    /** True when this was granted earlier in the session and is now not granted -- a revocation. */
    val previouslyGranted: Boolean,
    val servicesEnabled: Boolean,
)

object AvailabilityPublishing {

    /**
     * Every value the app can send, listed once so `scripts/check_cross_language_vocab.mjs` can
     * compare it with the callable's `allowed` list. A value here the callable rejects is a location
     * failure reported as a hard error while the position stays stored.
     */
    val BLOCK_REASON_WIRE_VALUES: List<String> = AvailabilityBlockReason.entries.map { it.wireValue }

    /** How long a published fix stays fresh enough to skip another request. */
    const val PUBLISH_INTERVAL_MS: Long = 45_000
    /** Mirror of the server's hard cap: a temporary pause can never become an effective permanent opt-out. */
    const val MAX_TEMPORARY_UNAVAILABILITY_MS: Long = 7L * 24 * 60 * 60 * 1000

    fun isValidTemporaryUnavailabilityDuration(durationMs: Long): Boolean =
        durationMs in 1..MAX_TEMPORARY_UNAVAILABILITY_MS

    /** The finite pause ends at the exact server-provided timestamp; an expired pause is not re-created. */
    fun isTemporaryPauseActive(unavailableUntilEpochMs: Long?, nowEpochMs: Long): Boolean =
        unavailableUntilEpochMs != null && unavailableUntilEpochMs > nowEpochMs

    /**
     * The decision for one tick.
     *
     * @param wantsAvailable what the worker's toggle says -- consent, not capability.
     * @param lastPublishAtMs when the last successful publish happened, or null if never.
     * @param hasUsableFix false when the last fix attempt failed outright (no provider answered).
     */
    fun nextTick(
        wantsAvailable: Boolean,
        capability: LocationCapability,
        nowMs: Long,
        lastPublishAtMs: Long?,
        hasUsableFix: Boolean,
    ): AvailabilityTick {
        // Consent first. A worker who is off is not tracked at all -- not "tracked but not shown".
        if (!wantsAvailable) return AvailabilityTick.Stop

        when {
            !capability.permissionGranted && capability.previouslyGranted ->
                return AvailabilityTick.ReportBlocked(AvailabilityBlockReason.PERMISSION_REVOKED)
            !capability.permissionGranted ->
                return AvailabilityTick.ReportBlocked(AvailabilityBlockReason.PERMISSION_DENIED)
            !capability.servicesEnabled ->
                return AvailabilityTick.ReportBlocked(AvailabilityBlockReason.SERVICES_OFF)
        }

        // The device can produce a fix but the attempt failed. Reporting it blocked is honest; a
        // fresh `lastLocationAt` would be a lie the dispatcher would act on.
        if (!hasUsableFix) return AvailabilityTick.ReportBlocked(AvailabilityBlockReason.SETTINGS_INSUFFICIENT)

        // A clock that moved backwards (timezone change, manual edit) must not make a fix look
        // permanently fresh. Old or future-published fixes are re-requested rather than trusted.
        val elapsed = lastPublishAtMs?.let { nowMs - it }
        if (lastPublishAtMs == null || elapsed == null || elapsed < 0 || elapsed >= PUBLISH_INTERVAL_MS) {
            return AvailabilityTick.RequestFix
        }
        return AvailabilityTick.Idle
    }

    /**
     * Should the loop keep running at all?
     *
     * Separate from [nextTick] because the answer survives a tick that reports a block: a worker
     * whose permission was revoked should be told once and then left alone, not nagged every 45
     * seconds, but the loop must still be able to resume if they grant it again.
     */
    fun shouldKeepTicking(wantsAvailable: Boolean): Boolean = wantsAvailable

    /**
     * True when the worker's toggle can be switched on at all.
     *
     * Turning availability on without a permission grant produces a worker who looks available and
     * is never contacted. The UI asks for the permission first; this answers whether asking again
     * is worth it.
     */
    fun canEnable(capability: LocationCapability): Boolean =
        capability.permissionGranted && capability.servicesEnabled
}
