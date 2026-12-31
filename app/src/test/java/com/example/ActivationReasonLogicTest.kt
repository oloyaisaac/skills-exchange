package com.example

import com.example.util.ActivationReasonLogic
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The client half of the operator-reason rule for `setWorkerActivationStatus`.
 *
 * The server refuses an activation or suspension with no stated reason and records it in `admin_audit`
 * beside the operator's uid. Before this rule the callable read `data?.reason` while the typed contract
 * declared no such field, so `payload()` dropped the explanation and every `WORKER_ACTIVATE` /
 * `WORKER_SUSPEND` row recorded no reason at all.
 *
 * These tests pin the client's half of that agreement. The values here must match
 * `REASON_MIN_LENGTH` and `REASON_MAX_LENGTH` in `functions/src/admin.ts`; if one side moves without
 * the other, the operator is told one thing and the server enforces another.
 */
class ActivationReasonLogicTest {

    @Test
    fun `the bounds match the server`() {
        // Not a tautology: these are the numbers in functions/src/admin.ts, and the server refuses below
        // the minimum and truncates above the maximum. A mismatch shows up as an operator whose reason
        // is accepted locally and refused after a round trip.
        assertEquals(5, ActivationReasonLogic.MIN_LENGTH)
        assertEquals(500, ActivationReasonLogic.MAX_LENGTH)
    }

    @Test
    fun `a short or blank reason is refused`() {
        assertFalse(ActivationReasonLogic.isSubmittable(null))
        assertFalse(ActivationReasonLogic.isSubmittable(""))
        assertFalse(ActivationReasonLogic.isSubmittable("   "))
        assertFalse(ActivationReasonLogic.isSubmittable("abcd"))
        assertFalse(ActivationReasonLogic.isSubmittable("\n\t"))
    }

    @Test
    fun `the minimum is inclusive, so the boundary agrees with the server`() {
        assertFalse(ActivationReasonLogic.isSubmittable("abcd"))
        assertTrue(ActivationReasonLogic.isSubmittable("abcde"))
        assertTrue(ActivationReasonLogic.isSubmittable("abcde"))
    }

    @Test
    fun `a real reason is accepted`() {
        assertTrue(ActivationReasonLogic.isSubmittable("chargeback reported by two residents"))
        assertTrue(ActivationReasonLogic.isSubmittable("KYC approved and training completed"))
        assertTrue(ActivationReasonLogic.isSubmittable("safety hold"))
    }

    @Test
    fun `whitespace is collapsed so padding cannot make a reason look longer`() {
        assertEquals("safety hold", ActivationReasonLogic.normalize("  safety   hold  "))
        assertEquals("line one line two", ActivationReasonLogic.normalize("line one\nline two"))
        assertEquals("tabs and newlines", ActivationReasonLogic.normalize("tabs\tand\r\nnewlines"))
    }

    @Test
    fun `padding alone is not a reason`() {
        // Six spaces is longer than the minimum in raw characters. It is not an explanation, and the
        // client must refuse it locally rather than send it and be refused after a round trip.
        assertFalse(ActivationReasonLogic.isSubmittable("      "))
        assertEquals("", ActivationReasonLogic.normalize("      "))
    }

    @Test
    fun `control and format characters are stripped`() {
        // NOT "suspend now": U+001B is a Cc control, which the server's `[\s\p{Cc}]+` rule turns into a
        // SPACE -- it does not delete it. So "\u001b[" becomes " [" and the escape's payload "[31m"
        // survives as literal text. Asserting the prettier "suspend now" is what let this test pass
        // review while contradicting `sanitizeReason`; the two sides must agree, and the server is the
        // authority. Verified against the real function, which yields exactly this string.
        assertEquals("suspend [31m now", ActivationReasonLogic.normalize("suspend\u001b[31m now"))
        assertEquals("safety hold", ActivationReasonLogic.normalize("safety\u0000hold"))
        // A zero-width joiner carries no meaning and round-trips badly.
        assertEquals("safetyhold", ActivationReasonLogic.normalize("safety\u200dhold"))
    }

    @Test
    fun `a reason is bounded without splitting a character`() {
        val long = "x".repeat(ActivationReasonLogic.MAX_LENGTH + 500)
        assertEquals(ActivationReasonLogic.MAX_LENGTH, ActivationReasonLogic.normalize(long).length)

        // Cut at the bound, then step back if the cut split a surrogate pair: a lone high surrogate is
        // not a character and does not round-trip through JSON.
        val emoji = "a".repeat(ActivationReasonLogic.MAX_LENGTH - 1) + "\uD83D\uDE00"
        val cut = ActivationReasonLogic.normalize(emoji)
        assertTrue("must not exceed the bound", cut.length <= ActivationReasonLogic.MAX_LENGTH)
        assertFalse("must not end on a high surrogate", cut.last().isHighSurrogate())
    }

    @Test
    fun `a reason at the bound is kept whole`() {
        val exact = "a".repeat(ActivationReasonLogic.MAX_LENGTH)
        assertEquals(ActivationReasonLogic.MAX_LENGTH, ActivationReasonLogic.normalize(exact).length)
        assertEquals(exact, ActivationReasonLogic.normalize(exact))
    }

    @Test
    fun `the guidance names the minimum and says where the text goes`() {
        // The message is the only thing telling an operator that the reason is recorded against their
        // account. If it stops saying that, the field looks optional again.
        val guidance = ActivationReasonLogic.guidance()
        assertTrue(guidance.contains(ActivationReasonLogic.MIN_LENGTH.toString()))
        assertTrue(guidance.contains("audit trail", ignoreCase = true))
        assertEquals(
            "the same sentence every time, so the UI and the tests cannot drift",
            guidance,
            ActivationReasonLogic.guidance()
        )
    }

    @Test
    fun `normalising is idempotent`() {
        // The ViewModel normalises before sending and the server normalises again on arrival. A value
        // that changes on the second pass would mean the audit row does not match what was shown.
        for (raw in listOf("safety hold", "  a  b  ", "x\u0000y", "quote \" inside", "emoji \uD83D\uDE00")) {
            val once = ActivationReasonLogic.normalize(raw)
            assertEquals(once, ActivationReasonLogic.normalize(once))
        }
    }
}
