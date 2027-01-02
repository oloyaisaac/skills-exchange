package com.example.util

/**
 * Scenario 8: the decisions on the "is this number really you?" screen, extracted so they can be TESTED.
 *
 * Compose cannot run in the JVM suite. The parts of that screen that can be WRONG are not visual: they are
 * how a verdict is presented and what the screen is allowed to say, and each has a failure mode a screenshot
 * would not show.
 *
 * THIS FILE DOES NOT COMPARE NUMBERS. The comparison happens on the server, deliberately: a client-side
 * comparison is one a patched or older build can get wrong on the side that matters, and "not us" printed
 * next to our real number is exactly what an attacker wants the tool to say. What lives here is how to SHOW
 * the server's answer without overstating it.
 */
object SupportCheckLogic {

    /**
     * The server's three answers. `CANNOT_TELL` is not an error and must not be shown as one:
     *
     *  - `OURS`       -- the number is the support line. Still says "we never ask for a PIN".
     *  - `NOT_OURS`   -- somebody is impersonating. This is the urgent one.
     *  - `CANNOT_TELL`-- the check could not run (no configured number, a failed request, or a number too
     *                    ambiguous to judge). Treating this as `NOT_OURS` would tell a person the genuine
     *                    support line is an impostor; treating it as `OURS` would clear a scammer. It is a
     *                    third thing and the screen has to have room for it.
     */
    enum class Verdict { OURS, NOT_OURS, CANNOT_TELL }

    /** Parse the server's verdict without ever inventing a confident answer. */
    fun verdictFrom(raw: String?): Verdict = when (raw) {
        "OURS" -> Verdict.OURS
        "NOT_OURS" -> Verdict.NOT_OURS
        // Anything unrecognised -- null, an empty string, a value from a newer server -- is CANNOT_TELL.
        // Defaulting to OURS would clear an attacker and defaulting to NOT_OURS would slander our own line.
        else -> Verdict.CANNOT_TELL
    }

    /**
     * Whether the "report this call" form should be offered, and how prominently.
     *
     * A `CANNOT_TELL` still offers it. The person is asking because something felt wrong, and refusing to
     * take a report because the number was ambiguous loses the report -- the ambiguity is about the NUMBER,
     * not about whether the caller was suspicious.
     */
    fun shouldOfferReport(verdict: Verdict): Boolean = true

    /** The urgency the screen should express, which is advice about what to do next, not decoration. */
    fun emphasisOf(verdict: Verdict): Emphasis = when (verdict) {
        Verdict.NOT_OURS -> Emphasis.URGENT
        Verdict.CANNOT_TELL -> Emphasis.CAUTION
        Verdict.OURS -> Emphasis.CALM
    }

    enum class Emphasis { URGENT, CAUTION, CALM }

    /**
     * Whether a reply to the check must carry the "we never ask" sentence.
     *
     * ALWAYS, including on `OURS`. The whole trap is that the attacker says the right number; a tool that
     * confirms the number and stops there has helped them. The sentence is appended to every answer.
     */
    fun mustIncludeNeverAsks(@Suppress("UNUSED_PARAMETER") verdict: Verdict): Boolean = true
}
