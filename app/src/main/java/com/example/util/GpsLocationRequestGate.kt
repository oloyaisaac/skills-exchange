package com.example.util

/**
 * A small, process-local generation gate for one GPS acquisition surface.
 *
 * Starting a request replaces the active identity. Completion and cancellation execute their state
 * transition while holding the same lock as [begin], so a callback cannot pass an identity check
 * and then race a newer request before it updates state. Callbacks for completed, cancelled, or
 * superseded identities are one-shot no-ops.
 */
internal class GpsLocationRequestGate {
    private val lock = Any()
    private var lastGeneration = 0L
    private var activeGeneration: Long? = null

    fun begin(onBegin: (requestId: Long) -> Unit = {}): Long = synchronized(lock) {
        val requestId = Math.addExact(lastGeneration, 1L)
        lastGeneration = requestId
        activeGeneration = requestId
        try {
            onBegin(requestId)
        } catch (error: Throwable) {
            // Keep the ID consumed, but do not leave a request active when its initialization failed.
            activeGeneration = null
            throw error
        }
        requestId
    }

    fun isActive(requestId: Long): Boolean = synchronized(lock) {
        activeGeneration == requestId
    }

    /** Run [action] atomically with respect to begin/complete, without consuming the request. */
    fun whileActive(requestId: Long, action: () -> Unit): Boolean = synchronized(lock) {
        if (activeGeneration != requestId) return@synchronized false
        action()
        true
    }

    /** Run one terminal callback only when its request is still active. */
    fun complete(requestId: Long, action: () -> Unit): Boolean = synchronized(lock) {
        if (activeGeneration != requestId) return@synchronized false
        activeGeneration = null
        action()
        true
    }

    /** Cancel the active request atomically; returns its identity, or null when none is active. */
    fun cancelActive(action: (requestId: Long) -> Unit = {}): Long? = synchronized(lock) {
        val requestId = activeGeneration ?: return@synchronized null
        activeGeneration = null
        action(requestId)
        requestId
    }

    /** Cancel only if [action] confirms that there is a cancellable platform read to stop. */
    fun cancelActiveIf(action: (requestId: Long) -> Boolean): Long? = synchronized(lock) {
        val requestId = activeGeneration ?: return@synchronized null
        if (!action(requestId)) return@synchronized null
        activeGeneration = null
        requestId
    }

    /** Invalidate any active request and run [action] under the gate even when none was active. */
    fun invalidate(action: (requestId: Long?) -> Unit) = synchronized(lock) {
        val requestId = activeGeneration
        activeGeneration = null
        action(requestId)
    }
}

/** A location callback is fresh only when its elapsed-realtime timestamp is not before the request. */
internal fun isGpsTimestampFresh(requestStartedAtNanos: Long, fixElapsedRealtimeNanos: Long): Boolean =
    requestStartedAtNanos >= 0L && fixElapsedRealtimeNanos >= requestStartedAtNanos

/** Location precision bound shared with the server's worker-availability validation. */
internal const val GPS_MAX_ACCURACY_METERS = 1_000f

internal enum class GpsFixValidation {
    ACCEPTED,
    PERMISSION_REVOKED,
    STALE,
    INVALID,
}

/**
 * Validate the evidence needed before a callback may expose a location. Permission is checked first,
 * then the monotonic timestamp, then the paired coordinate/accuracy values.
 */
internal fun validateGpsFix(
    permissionGranted: Boolean,
    requestStartedAtNanos: Long,
    fixElapsedRealtimeNanos: Long,
    latitude: Double,
    longitude: Double,
    accuracyMeters: Float,
): GpsFixValidation = when {
    !permissionGranted -> GpsFixValidation.PERMISSION_REVOKED
    !isGpsTimestampFresh(requestStartedAtNanos, fixElapsedRealtimeNanos) -> GpsFixValidation.STALE
    !isValidGpsFix(latitude, longitude, accuracyMeters) -> GpsFixValidation.INVALID
    else -> GpsFixValidation.ACCEPTED
}

/** Reject malformed or too imprecise fixes before they can become a job pin or published position. */
internal fun isValidGpsFix(latitude: Double, longitude: Double, accuracyMeters: Float): Boolean =
    latitude.isFinite() && latitude in -90.0..90.0 &&
        longitude.isFinite() && longitude in -180.0..180.0 &&
        accuracyMeters.isFinite() && accuracyMeters > 0f && accuracyMeters <= GPS_MAX_ACCURACY_METERS

/**
 * Best-effort cancellation for a single platform location update. Completion and cancellation are
 * mutually exclusive; installing the platform removal action after cancellation removes it at once.
 */
class LocationRequestHandle internal constructor() {
    private val lock = Any()
    private var completed = false
    private var cancelled = false
    private var cancellationAction: (() -> Unit)? = null

    fun cancel() {
        val action = synchronized(lock) {
            if (completed || cancelled) return
            cancelled = true
            cancellationAction.also { cancellationAction = null }
        }
        runCatching { action?.invoke() }
    }

    internal fun complete(): Boolean = synchronized(lock) {
        if (completed || cancelled) return@synchronized false
        completed = true
        cancellationAction = null
        true
    }

    internal fun installCancellationAction(action: () -> Unit) {
        val cancelImmediately = synchronized(lock) {
            when {
                cancelled -> true
                completed -> false
                else -> {
                    cancellationAction = action
                    false
                }
            }
        }
        if (cancelImmediately) runCatching(action)
    }

    internal fun isActive(): Boolean = synchronized(lock) { !completed && !cancelled }
}
