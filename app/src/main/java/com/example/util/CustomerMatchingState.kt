package com.example.util

/**
 * MATCH-010: what the customer is told about their job's matching.
 *
 * Three rules, each of which is a criterion:
 *
 *   1. **States are read from the backend, never invented.** Every [CustomerMatchingState] below maps
 *      to a value the backend actually writes: `jobs.status` and `jobs.dispatchOutcome`. There is no
 *      local "searching..." state that the app enters on its own.
 *   2. **State survives restart and process death.** That is a consequence of (1) — because the state
 *      is the job document, re-reading the job is all a restart needs. Nothing is cached in memory as
 *      the source of truth.
 *   3. **No fake progress or worker counts.** The backend never tells the customer how many workers
 *      were contacted, and this must not estimate one. A progress bar that fills on a timer is the
 *      single most common way a marketplace lies to its users.
 *
 * The distinction between the unsuccessful outcomes matters to the customer and is why they are not
 * collapsed: "no one was available near you" (try a wider area or later), "everyone we asked said no"
 * (a different problem, and worth knowing), and "we could not find your location" (a fix on their side)
 * lead to different actions.
 */
sealed interface CustomerMatchingState {
    /** The job is posted and the dispatcher may still contact workers. */
    data object Searching : CustomerMatchingState

    /** A worker accepted. `workerName` may be null when the catalogue row has no name yet. */
    data class Assigned(val workerName: String?) : CustomerMatchingState

    /** The customer cancelled. Terminal. */
    data object Cancelled : CustomerMatchingState

    /** The job expired before anyone was found. Terminal. */
    data object Expired : CustomerMatchingState

    /**
     * Matching stopped without a worker. The reason is the backend's own vocabulary, carried through
     * rather than mapped to a single apologetic sentence.
     */
    data class NotMatched(val reason: NotMatchedReason) : CustomerMatchingState

    /**
     * The job exists but its dispatch state cannot be read, or the document has no dispatch fields
     * because matching was never enabled for it. Distinct from [Searching]: claiming to be searching
     * for a job that is not being dispatched is exactly the invented state this story forbids.
     */
    data object NotDispatched : CustomerMatchingState
}

/** Why matching stopped, in the terms the customer can act on. */
enum class NotMatchedReason {
    /** Nobody eligible was within any configured radius. */
    NO_ELIGIBLE_WORKERS,

    /** Workers were contacted and all of them declined. */
    ALL_DECLINED,

    /** Workers were contacted and none answered in time. */
    ALL_TIMED_OUT,

    /** Every radius was tried and none produced an available worker. */
    RADII_EXHAUSTED,

    /** The total dispatch duration was used up. */
    ATTEMPTS_EXHAUSTED,

    /** The job had no pinned coordinates, so the dispatcher refused to guess. */
    NO_LOCATION,

    /** Dispatch stopped on an internal inconsistency. Shown honestly, not hidden. */
    ERROR,

    /** An outcome the client does not recognise. Rendered as a neutral failure, never as success. */
    UNKNOWN;

    companion object {
        fun fromWire(value: String?): NotMatchedReason = when (value?.uppercase()) {
            "NO_ELIGIBLE_WORKERS" -> NO_ELIGIBLE_WORKERS
            "ALL_DECLINED" -> ALL_DECLINED
            "ALL_TIMED_OUT" -> ALL_TIMED_OUT
            "RADII_EXHAUSTED" -> RADII_EXHAUSTED
            "ATTEMPTS_EXHAUSTED" -> ATTEMPTS_EXHAUSTED
            "NO_LOCATION" -> NO_LOCATION
            "ERROR" -> ERROR
            else -> UNKNOWN
        }
    }
}

object CustomerMatchingStateReader {

    /**
     * Derive the state from the job document.
     *
     * @param status the job's own status, as stored.
     * @param assignedProviderUid set when a worker won.
     * @param assignedProviderName the display name written with the assignment, if any.
     * @param dispatchEnabled whether the customer opted into dispatch.
     * @param dispatchOutcome the terminal outcome, if the dispatcher recorded one.
     */
    fun read(
        status: String?,
        assignedProviderUid: String?,
        assignedProviderName: String?,
        dispatchEnabled: Boolean,
        dispatchOutcome: String?,
    ): CustomerMatchingState {
        val normalized = status?.uppercase()?.trim().orEmpty()

        // Assignment first: it is the most consequential fact and outranks any stale outcome. A job
        // can carry an older `dispatchOutcome` from a previous attempt cycle; the assignment is what
        // the customer is waiting for.
        if (!assignedProviderUid.isNullOrBlank()) {
            return CustomerMatchingState.Assigned(assignedProviderName?.takeIf { it.isNotBlank() })
        }

        if (normalized == "CANCELLED" || normalized == "CANCELED") return CustomerMatchingState.Cancelled
        if (normalized == "EXPIRED") return CustomerMatchingState.Expired

        // The opt-out is the current server authorization, so it outranks any outcome snapshot
        // from an older dispatch cycle. Attempt history remains durable on the server; this card must
        // show that matching is currently off rather than imply an old result is still active.
        if (!dispatchEnabled) return CustomerMatchingState.NotDispatched

        val outcome = dispatchOutcome?.uppercase()?.trim().orEmpty()
        when (outcome) {
            "ASSIGNED" ->
                // The job says a worker was assigned but the uid is missing. Something is inconsistent
                // between the two fields; showing "searching" would be a lie and showing "assigned"
                // would be unactionable, so it is surfaced as the unknown failure.
                return CustomerMatchingState.NotMatched(NotMatchedReason.UNKNOWN)
            "CANCELLED" -> return CustomerMatchingState.Cancelled
            "JOB_EXPIRED" -> return CustomerMatchingState.Expired
            "" -> Unit
            else -> return CustomerMatchingState.NotMatched(NotMatchedReason.fromWire(outcome))
        }

        // No outcome and no assignment. The explicit server opt-in above is the condition that
        // makes "searching" honest; the client never enters this state optimistically.
        return CustomerMatchingState.Searching
    }

    /**
     * Can the customer cancel from here?
     *
     * False once a worker has accepted: cancelling a job someone is already travelling to is a
     * different operation with different money attached, and a button that quietly does the wrong
     * thing is worse than no button.
     */
    fun canCancel(state: CustomerMatchingState): Boolean =
        state is CustomerMatchingState.Searching || state is CustomerMatchingState.NotDispatched

    /**
     * Is the state terminal? Used to stop re-reading a job document that cannot change further.
     */
    fun isTerminal(state: CustomerMatchingState): Boolean = when (state) {
        is CustomerMatchingState.Searching -> false
        is CustomerMatchingState.NotDispatched -> false
        else -> true
    }
}
