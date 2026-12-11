package com.example

import com.example.util.SupportCheckLogic
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Scenario 8: the client half of the impersonation screen.
 *
 * These are the decisions that can be wrong. The number COMPARISON is not here on purpose -- it happens on
 * the server, because a client-side comparison is one a patched or older build can get wrong on the side
 * that matters. What is tested is how the screen treats the server's answer.
 *
 * The first test is the one worth having. `CANNOT_TELL` is a real third answer, and collapsing it in either
 * direction does harm: into NOT_OURS it tells somebody their genuine support line is an impostor, and into
 * OURS it clears a scammer.
 */
class SupportCheckLogicTest {

    @Test
    fun `an unrecognised verdict is CANNOT_TELL, never a confident answer`() {
        // The dangerous defaults this rules out: `null` from a failed request, an empty string, or a value a
        // newer server starts returning. None of them may become OURS or NOT_OURS by accident.
        assertEquals(SupportCheckLogic.Verdict.CANNOT_TELL, SupportCheckLogic.verdictFrom(null))
        assertEquals(SupportCheckLogic.Verdict.CANNOT_TELL, SupportCheckLogic.verdictFrom(""))
        assertEquals(SupportCheckLogic.Verdict.CANNOT_TELL, SupportCheckLogic.verdictFrom("MAYBE"))
        assertEquals(SupportCheckLogic.Verdict.CANNOT_TELL, SupportCheckLogic.verdictFrom("ours"))
        // And the three real values still map.
        assertEquals(SupportCheckLogic.Verdict.OURS, SupportCheckLogic.verdictFrom("OURS"))
        assertEquals(SupportCheckLogic.Verdict.NOT_OURS, SupportCheckLogic.verdictFrom("NOT_OURS"))
        assertEquals(SupportCheckLogic.Verdict.CANNOT_TELL, SupportCheckLogic.verdictFrom("CANNOT_TELL"))
    }

    @Test
    fun `a confirmed match is still only CAUTION, because the sentence must appear`() {
        // A matching number does NOT mean the caller was us -- a SIM can be swapped onto the right number.
        // The screen stays calm but keeps the warning, which is why this is CALM rather than something that
        // suppresses the sentence.
        assertEquals(SupportCheckLogic.Emphasis.CALM, SupportCheckLogic.emphasisOf(SupportCheckLogic.Verdict.OURS))
        assertTrue(SupportCheckLogic.mustIncludeNeverAsks(SupportCheckLogic.Verdict.OURS))
    }

    @Test
    fun `every verdict carries the never-asks sentence, including a match`() {
        // The attack names the right number. A tool that confirms it and stops has helped the attacker, so
        // the sentence is unconditional -- it is not a "not us" message, it is a "whoever this is" message.
        for (verdict in SupportCheckLogic.Verdict.entries) {
            assertTrue(
                "the never-asks sentence must be shown for $verdict",
                SupportCheckLogic.mustIncludeNeverAsks(verdict)
            )
        }
    }

    @Test
    fun `a report can be filed for every verdict, including when the number was ambiguous`() {
        // Somebody who was suspicious enough to open this screen should be able to say so even if the number
        // could not be judged. Refusing the report because the NUMBER was ambiguous loses a report about the
        // CALL, which is a different question.
        for (verdict in SupportCheckLogic.Verdict.entries) {
            assertTrue(
                "the report must be offered for $verdict",
                SupportCheckLogic.shouldOfferReport(verdict)
            )
        }
    }

    @Test
    fun `a stranger's number is URGENT and an ambiguous one is only CAUTION`() {
        assertEquals(
            SupportCheckLogic.Emphasis.URGENT,
            SupportCheckLogic.emphasisOf(SupportCheckLogic.Verdict.NOT_OURS)
        )
        // Not URGENT: telling somebody their real number is an impostor (or that an ambiguous one is) is the
        // failure this whole feature exists to prevent, so the screen does not shout when it does not know.
        assertEquals(
            SupportCheckLogic.Emphasis.CAUTION,
            SupportCheckLogic.emphasisOf(SupportCheckLogic.Verdict.CANNOT_TELL)
        )
    }
}
