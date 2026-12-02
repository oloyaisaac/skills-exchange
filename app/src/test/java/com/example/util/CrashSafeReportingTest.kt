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
        assertFalse("the NIN digits must not survive", reported.contains("31019880042"))
        assertTrue("the surrounding words are kept", reported.contains("NIN"))
        assertTrue("the rejection reason is kept", reported.contains("rejected"))
    }

    @Test
    fun `a phone number in either format is masked`() {
        assertFalse(CrashSafeReporting.message(Exception("+256 772 198 420 refused")).contains("772"))
        assertFalse(CrashSafeReporting.message(Exception("call 0772198420")).contains("0772198420"))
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
