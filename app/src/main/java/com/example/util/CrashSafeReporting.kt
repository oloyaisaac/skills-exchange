package com.example.util

/**
 * R09/R11: one place where a throwable becomes text that may leave the device.
 *
 * Crashlytics and any future crash reporter upload the message of an uncaught exception unprompted.
 * Exception messages in this app are interpolated strings — `NIN CM31019880042E rejected` is the
 * shape — so handing a raw `Throwable` to a reporter ships an identity or contact number off the
 * device. `scripts/check_no_pii_logs.mjs` cannot catch this: the value is inside an arbitrary
 * message, not under a named field.
 *
 * Reporting code must therefore use this instead of `e.message`, and the guard
 * `scripts/check_crash_reporting_scrub.mjs` fails when a `Log` call interpolates `e.message`
 * (or `error.message`) without going through it.
 *
 * What this does NOT do: it masks digit runs, grouped or consecutive. Names, addresses and free-text
 * chat survive it, and a number spelled out in words survives it. A crash report's contents still
 * have to be described honestly in the privacy notice before a reporter is added — this is a floor,
 * not a complete redaction.
 */
object CrashSafeReporting {

    /**
     * Digit runs that a person would read as one number even though spaces separate them:
     * `+256 772 198 420`, `0772 198 420`, `256-772-198-420`.
     */
    private val GROUPED_DIGITS = Regex("""\+?\d[\d \-]{6,}\d""")

    /** A throwable's message, safe to log or attach to a crash report. */
    fun message(error: Throwable): String = scrubGroupedDigits(error.message ?: "unknown")

    /**
     * `scrubIdentifiers` masks runs of 5+ *consecutive* digits, so a phone number written in the
     * grouped style this app displays (`+256 772 198 420`) passes through it untouched — each run is
     * three digits. That is not a hypothetical: the first version of this file shipped exactly that
     * hole and its own test caught it.
     */
    fun scrubGroupedDigits(text: String): String =
        GuarantorValidators.scrubIdentifiers(GROUPED_DIGITS.replace(text) { "[scrubbed]" })

    /**
     * A throwable's class name only. Preferred over [message] where the cause is what matters:
     * a class name carries no user data at all, which is why most call sites use it.
     */
    fun type(error: Throwable): String = error.javaClass.simpleName
}
