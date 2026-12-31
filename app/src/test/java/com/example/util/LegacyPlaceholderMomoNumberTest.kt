package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * N7: the platform must never present "+256 772 198 420" as somebody's payment number.
 *
 * Before this fix the job-creation path wrote that constant into *every* new job, and the payment
 * sheet pre-filled its "pay from" field from the job. A resident opening the sheet was invited to pay
 * from a number belonging to an uninvolved stranger, and the constant travelled to Firestore with
 * every job document. Rows created before the fix still carry it, so the value has to be treated as
 * "not set" everywhere -- not merely stopped at the point of creation.
 *
 * The server applies the identical rule in `functions/src/momoCollection.ts`
 * (`RETIRED_PLACEHOLDER_MOMO_NUMBER`); these tests keep the client half honest.
 */
class LegacyPlaceholderMomoNumberTest {

    @Test
    fun `the retired placeholder is pinned to the exact historical value`() {
        // The literal is load-bearing: it must keep matching the rows already written to devices and
        // to Firestore. Changing it here without a data migration would silently un-retire the
        // number on every existing job, and payments would start pointing at the stranger again.
        assertEquals("+256 772 198 420", ProfileValidators.LEGACY_PLACEHOLDER_MOMO_NUMBER)
    }

    @Test
    fun `the placeholder resolves to empty rather than to a payable number`() {
        assertEquals("", ProfileValidators.effectivePaymentNumber("+256 772 198 420"))
        // Surrounding whitespace must not let it slip through as a real number.
        assertEquals("", ProfileValidators.effectivePaymentNumber("  +256 772 198 420  "))
        assertEquals("", ProfileValidators.effectivePaymentNumber("\t+256 772 198 420\n"))
    }

    @Test
    fun `a resident's own number passes through unchanged`() {
        assertEquals("+256 700 123 456", ProfileValidators.effectivePaymentNumber("+256 700 123 456"))
        // Trimmed, but otherwise untouched -- formatting is preserved for display.
        assertEquals("+256 700 123 456", ProfileValidators.effectivePaymentNumber("  +256 700 123 456 "))
        // A different last digit is a different person and must not be caught by the rule.
        assertEquals("+256 772 198 421", ProfileValidators.effectivePaymentNumber("+256 772 198 421"))
        // The same digits without the country code are a formatting variant of a real number, not
        // the retired placeholder; the rule is an exact match on the retired value only.
        assertEquals("0772198420", ProfileValidators.effectivePaymentNumber("0772198420"))
    }

    @Test
    fun `an absent number stays absent`() {
        assertEquals("", ProfileValidators.effectivePaymentNumber(""))
        assertEquals("", ProfileValidators.effectivePaymentNumber("   "))
    }

    @Test
    fun `the placeholder is well formed, which is why identity must exclude it`() {
        val placeholder = ProfileValidators.LEGACY_PLACEHOLDER_MOMO_NUMBER

        // It passes the ordinary phone-number check: nothing about its shape reveals that it is not
        // a real person. A format-based guard could never have caught this; only an explicit
        // equality check on the retired value can.
        assertTrue(ProfileValidators.isValidPhone(placeholder))
        assertFalse(ProfileValidators.effectivePaymentNumber(placeholder).isNotEmpty())
    }

    @Test
    fun `normalising the placeholder still equals the retired value`() {
        // The server compares normalised MSISDNs, so the client-side literal must survive
        // normalisation identically or the two halves of the rule would disagree.
        assertNotEquals("", ProfileValidators.normalizePhoneDigits(ProfileValidators.LEGACY_PLACEHOLDER_MOMO_NUMBER))
        assertEquals("256772198420", ProfileValidators.normalizePhoneDigits(ProfileValidators.LEGACY_PLACEHOLDER_MOMO_NUMBER))
    }
}
