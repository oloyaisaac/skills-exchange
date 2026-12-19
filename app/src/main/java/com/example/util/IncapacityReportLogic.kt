package com.example.util

/**
 * Scenario 3: the decisions the incapacity screen makes, extracted so they can be TESTED without a device.
 *
 * The sheet itself is Compose, and Compose cannot run in the JVM suite. But the parts of it that can be
 * WRONG are not visual: they are the judgements below, and every one of them has a failure mode that a
 * screenshot would not show.
 *
 * A note on what this file is NOT: it is not a second opinion on the server's rules. The server accepts a
 * `jobId` and a `note`, derives the reporter's role from the job document itself, and refuses a note under
 * five characters. An earlier draft of this object invented a `preset` vocabulary and a client-supplied
 * `reporterRole`, neither of which the server reads. The presets below are therefore CLIENT-SIDE LABELS --
 * they fill the note, they are not sent as a separate field, and there is nothing on the server they must
 * match. What is asserted in the test is the properties of the labels, not a vocabulary shared with a server
 * that does not have one.
 */
object IncapacityReportLogic {

    /**
     * The minimum the server accepts, mirrored so the sheet can disable the button instead of letting the
     * person submit and be refused. Read from `MIN_INCAPACITY_NOTE` in `functions/src/workerIncapacity.ts`;
     * `WorkerIncapacityLogicTest` reads that file and fails if the two disagree, so this constant cannot rot.
     */
    const val MIN_NOTE_LENGTH = 5

    /**
     * The one-tap chips, in the order they are offered.
     *
     * ORDER IS A SAFETY DECISION, not an aesthetic one. "Collapsed" is first because a person opening this
     * screen with somebody unconscious in front of them will reach for the first chip they can hit. "Fainted
     * and awake" is last of the concrete ones because it is the least urgent -- the person is conscious again.
     *
     * Each label is a complete sentence fragment a support agent can act on, and each is at least
     * [MIN_NOTE_LENGTH] characters so that tapping a chip and submitting immediately is a valid report. That
     * property is asserted in the test; a label shortened to "OK" would silently stop working.
     */
    val PRESETS: List<String> = listOf(
        "Collapsed and not responding",
        "Trouble breathing",
        "Injured and cannot continue",
        "Fainted, awake now",
        "Something else happened"
    )

    /**
     * Resource ids for the same five chips, in the same order.
     *
     * The ENGLISH text above is what the test asserts the properties of (length, urgency order). The ids are
     * what the sheet renders, because a chip has to be in the reader's language. Two lists that must stay in
     * step is a drift hazard, so there is one entry per index and a test proves the counts match -- a sixth
     * chip added to one list and not the other fails the suite instead of rendering a missing chip.
     */
    val PRESET_RESOURCE_IDS: List<Int> = listOf(
        com.example.R.string.incapacity_preset_collapsed,
        com.example.R.string.incapacity_preset_breathing,
        com.example.R.string.incapacity_preset_injured,
        com.example.R.string.incapacity_preset_fainted,
        com.example.R.string.incapacity_preset_other
    )

    /** What the person typed, or the chip's label when they typed nothing. */
    fun noteFor(presetLabel: String?, typed: String): String =
        typed.trim().ifEmpty { presetLabel?.trim().orEmpty() }

    /**
     * Whether a note is long enough for the server to accept it.
     *
     * Deliberately the SAME rule as the server, not a stricter one. A client that demanded more than the
     * server does would block the person this feature exists for; a client that demanded less would let them
     * submit and be refused, which is worse when they are in a hurry.
     */
    fun noteIsSubmittable(note: String): Boolean = note.trim().length >= MIN_NOTE_LENGTH

    /**
     * Whether the report the server acknowledged actually means the job is paused.
     *
     * THIS IS THE MOST IMPORTANT FUNCTION IN THE FILE. `reportWorkerIncapacity` returns a reportId or
     * nothing, and a 200 WITHOUT ONE means NOTHING WAS STORED -- the job is not paused, the timer is still
     * running and the money is not frozen. Showing "the job is paused" over that response would stop the
     * person from trying again, which is the one mistake this feature cannot afford.
     *
     * A blank id counts as absent: a server that returned `""` stored nothing either.
     */
    fun filedFromResponse(reportId: String?): Boolean = !reportId.isNullOrBlank()

    /** Which body text the sheet shows, given who is looking. */
    fun audience(viewerIsWorker: Boolean): Audience = if (viewerIsWorker) Audience.WORKER else Audience.RESIDENT

    enum class Audience { WORKER, RESIDENT }

    /**
     * Whether to OFFER the withdraw control.
     *
     * Withdrawing lifts the freeze, and only the reporter may do it. The server enforces that; this decides
     * only whether to show the button, because a control that always fails reads as a broken app rather than
     * as a rule. When it is hidden, the sheet says who can undo it instead.
     */
    fun canOfferWithdraw(hasOpenReport: Boolean, viewerIsReporter: Boolean): Boolean =
        hasOpenReport && viewerIsReporter
}
