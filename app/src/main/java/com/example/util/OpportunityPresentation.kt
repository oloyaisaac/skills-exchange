package com.example.util

/**
 * MATCH-011: what the worker's opportunity screen is allowed to show.
 *
 * The criterion is "never present an opportunity the backend would refuse". That is not a UI nicety:
 * a button that looks live and answers `deadline-exceeded` teaches the worker that the app lies, and
 * a countdown that keeps ticking past the server's deadline invites exactly that tap.
 *
 * The deadline comes from the server-stamped attempt document. Nothing here reads the phone's clock
 * for anything but the difference against it, and a phone whose clock is far off is treated as
 * unreliable rather than trusted -- the server decides, and this decides what to render given that.
 */
sealed interface OpportunityState {
    /** An offer that can still be accepted: the countdown is running. */
    data class Open(
        val jobId: String,
        val attemptNumber: Int,
        val secondsRemaining: Int,
        val serviceLabel: String,
    ) : OpportunityState

    /**
     * The deadline has passed but the sweep has not closed the attempt yet. The screen says so and
     * offers no buttons: the server would refuse, so the client must not ask.
     */
    data class Expired(val jobId: String, val attemptNumber: Int) : OpportunityState

    /**
     * The backend already knows this worker answered (accepted or declined), or the attempt closed.
     * Kept distinct from [Expired] because "you said no" and "it is gone" are different sentences.
     */
    data class Answered(val jobId: String, val attemptNumber: Int, val accepted: Boolean) : OpportunityState
}

object OpportunityPresentation {

    /**
     * How far apart the phone's clock and the server's may be before the screen says so.
     *
     * This does NOT adjust the countdown. Making a device 30 s fast see a longer window would present
     * an opportunity the backend refuses -- the exact thing this story forbids -- so the countdown
     * uses the phone's clock as given and the server remains the authority on whether a tap lands.
     * The constant's only job is to decide when to warn the worker that their clock is off, because
     * a countdown that is wrong in either direction is worth explaining rather than hiding.
     */
    const val CLOCK_SKEW_TOLERANCE_MS: Long = 30_000

    /**
     * @param deadlineMs the server-stamped deadline on the attempt.
     * @param nowMs the phone's clock.
     * @param myResponse "ACCEPTED" / "DECLINED" if this device already answered, else null.
     */
    fun present(
        jobId: String,
        attemptNumber: Int,
        serviceLabel: String,
        deadlineMs: Long,
        nowMs: Long,
        myResponse: String?,
    ): OpportunityState {
        when (myResponse?.uppercase()) {
            "ACCEPTED" -> return OpportunityState.Answered(jobId, attemptNumber, accepted = true)
            "DECLINED" -> return OpportunityState.Answered(jobId, attemptNumber, accepted = false)
        }

        val remainingMs = deadlineMs - nowMs
        if (remainingMs <= 0) return OpportunityState.Expired(jobId, attemptNumber)

        // Ceiling, not floor: 4.2 s left must not render "4 s" and then die a fifth of a second early
        // while the server would still have accepted.
        val seconds = ((remainingMs + 999) / 1000).toInt().coerceAtLeast(1)
        return OpportunityState.Open(jobId, attemptNumber, seconds, serviceLabel)
    }

    /**
     * Should the screen accept a tap? False for anything but [OpportunityState.Open].
     *
     * This is the one place the "never present an opportunity the backend would refuse" rule is
     * expressed for the button, so every screen that draws one can share the answer instead of
     * re-deriving it from its own copy of the deadline.
     */
    fun canRespond(state: OpportunityState): Boolean = state is OpportunityState.Open

    /**
     * True when the phone's clock is far enough from the server's to be worth telling the worker.
     *
     * Compared against the skew tolerance rather than an arbitrary ten minutes: the same threshold
     * that decides whether an offer renders as open should decide whether the clock is suspect.
     */
    fun clockLooksWrong(serverNowMs: Long, deviceNowMs: Long): Boolean =
        kotlin.math.abs(serverNowMs - deviceNowMs) > CLOCK_SKEW_TOLERANCE_MS
}
