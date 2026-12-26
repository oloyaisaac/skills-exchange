package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * R09/R11: the contract that makes a crash report safe to send.
 *
 * These assert the property the crash-reporting order in `audit/REVIEWER_30.md` §5c depends on: a
 * throwable's message cannot carry a run of five or more digits off the device. The cases are taken
 * from the message shapes this app actually throws — the NIN rejection is the string the existing
 * `GuarantorValidatorsTest` uses, which is how the leak was found.
 */
@RunWith(JUnit4::class)
class CrashSafeReportingTest {

    @Test
    fun `an identity number in an exception message is masked`() {
        val reported = CrashSafeReporting.message(Exception("NIN CM31019880042E rejected"))
        assertFalse("the NIN digits must not survive", Regex("\\d{3,}").containsMatchIn(reported))
        assertTrue("the surrounding words are kept", reported.contains("NIN"))
        assertTrue("the rejection reason is kept", reported.contains("rejected"))
    }

    /**
     * The grouped form is the one this app displays, and it is the one the first version of
     * `CrashSafeReporting` leaked: `scrubIdentifiers` masks runs of five or more *consecutive* digits,
     * and `+256 772 198 420` is four runs of three. Asserting on a substring was too weak to catch a
     * partial pass; these assert that no run of three or more digits survives at all.
     */
    @Test
    fun `a phone number in any display format is masked`() {
        val formats = listOf(
            "+256 772 198 420 refused",
            "0772 198 420",
            "0772198420",
            "256-772-198-420"
        )
        for (format in formats) {
            val reported = CrashSafeReporting.message(Exception(format))
            assertFalse(
                "digits survived scrubbing of \"$format\": $reported",
                Regex("\\d{3,}").containsMatchIn(reported)
            )
        }
    }

    @Test
    fun `a null message does not throw`() {
        assertEquals("unknown", CrashSafeReporting.message(Exception()))
    }

    @Test
    fun `the type is the class name and carries no data`() {
        assertEquals("IllegalStateException", CrashSafeReporting.type(IllegalStateException("secret 12345")))
    }

    @Test
    fun `prose without digits is left alone so reports stay diagnosable`() {
        val message = "Quotation expired before escrow could be released"
        assertEquals(message, CrashSafeReporting.message(Exception(message)))
    }
}
