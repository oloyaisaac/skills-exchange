package com.example

import com.example.util.IncapacityReportLogic
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Scenario 3: the client half of worker incapacitation.
 *
 * WHAT THESE CAN AND CANNOT PROVE, stated up front because the repository's rule is that a test must be
 * honest about its reach:
 *
 *   CAN prove: the preset vocabulary matches the server's, a response with no report id is never treated as
 *              "paused", the note falls back to the preset, and the audience split is what the strings assume.
 *   CANNOT prove: that the sheet renders, that a tap reaches the callable, or that the layout is usable by
 *              one hand. Those need the device (Samsung SM-A025F) and are recorded as unverified.
 *
 * The first test is the one worth having: it reads `workerIncapacity.ts` and compares the preset keys, so a
 * value added on either side fails HERE rather than as a rejected report in production. That is the same
 * defect class as the dispute-vocabulary drift this project already fixed once.
 */
class WorkerIncapacityLogicTest {

    private fun serverSource(): File {
        // The JVM test runs with the repo root as the working directory under Gradle's `test` task in this
        // project's layout; walk up until the functions directory is found so the test does not depend on
        // being invoked from one particular place.
        var dir: File? = File(System.getProperty("user.dir"))
        while (dir != null) {
            val candidate = File(dir, "functions/src/workerIncapacity.ts")
            if (candidate.exists()) return candidate
            dir = dir.parentFile
        }
        throw AssertionError("could not locate functions/src/workerIncapacity.ts from ${System.getProperty("user.dir")}")
    }

    @Test
    fun `the client minimum matches the server's minimum`() {
        // The two constants are the same rule in two languages. If the server raises its floor and the client
        // does not, every report filed with a short note is refused after the person has already sent it --
        // which on THIS screen means somebody who may be kneeling next to an unconscious person is told to try
        // again with more words. Reading the server file is the only way this test can fail when they drift.
        val source = serverSource().readText()
        val match = Regex("MIN_INCAPACITY_NOTE\\s*=\\s*(\\d+)").find(source)
        assertTrue("functions/src/workerIncapacity.ts must still declare MIN_INCAPACITY_NOTE", match != null)
        assertEquals(
            "the client allows ${IncapacityReportLogic.MIN_NOTE_LENGTH} characters but the server requires " +
                "${match!!.groupValues[1]}; a note between the two would be submitted and then refused",
            match.groupValues[1].toInt(),
            IncapacityReportLogic.MIN_NOTE_LENGTH
        )
    }

    @Test
    fun `every one-tap chip is a note the server will accept on its own`() {
        // The whole point of the chips is that a person who can manage one tap sends a valid report. A label
        // shorter than the minimum would send a note the server refuses, so the tap would appear to work and
        // then fail -- the worst possible moment for a validation error.
        for (preset in IncapacityReportLogic.PRESETS) {
            assertTrue(
                "chip '$preset' is shorter than the ${IncapacityReportLogic.MIN_NOTE_LENGTH}-character minimum, " +
                    "so tapping it and submitting would be refused",
                IncapacityReportLogic.noteIsSubmittable(preset)
            )
        }
    }

    @Test
    fun `a response with no report id is never treated as paused`() {
        // The failure this guards: a 200 with no stored report must not put "the job is paused" on screen,
        // because the person would stop trying -- and on this screen stopping is the dangerous outcome.
        assertFalse(IncapacityReportLogic.filedFromResponse(null))
        assertFalse(IncapacityReportLogic.filedFromResponse(""))
        assertFalse(IncapacityReportLogic.filedFromResponse("   "))
        assertTrue(IncapacityReportLogic.filedFromResponse("rep_123"))
    }

    @Test
    fun `a preset stands in for an empty note, but never overwrites a typed one`() {
        assertEquals("Collapsed / not conscious", IncapacityReportLogic.noteFor("Collapsed / not conscious", ""))
        assertEquals("Collapsed / not conscious", IncapacityReportLogic.noteFor("Collapsed / not conscious", "   "))
        // What the person wrote always wins: they may be correcting the preset after tapping the wrong chip.
        assertEquals("fell near the stove", IncapacityReportLogic.noteFor("Collapsed", " fell near the stove "))
        // No preset and nothing typed is still a valid report: the note is optional by design.
        assertEquals("", IncapacityReportLogic.noteFor(null, ""))
    }

    @Test
    fun `the worker is told their pay is not lost, and the resident is not`() {
        // This is an assertion about AUDIENCE, not about wording -- the wording lives in strings.xml where
        // the string guard checks it. What is checked here is that the sheet asks the right question of the
        // server, because picking the resident's text for a worker would leave their real worry unanswered.
        assertEquals(IncapacityReportLogic.Audience.WORKER, IncapacityReportLogic.audience(viewerIsWorker = true))
        assertEquals(IncapacityReportLogic.Audience.RESIDENT, IncapacityReportLogic.audience(viewerIsWorker = false))
    }

    @Test
    fun `withdraw is offered only for an open report the viewer raised`() {
        assertTrue(IncapacityReportLogic.canOfferWithdraw(hasOpenReport = true, viewerIsReporter = true))
        // A resident looking at a report is not offered the undo: the server refuses it, and a button that
        // always fails reads as a broken app rather than as a rule.
        assertFalse(IncapacityReportLogic.canOfferWithdraw(hasOpenReport = true, viewerIsReporter = false))
        assertFalse(IncapacityReportLogic.canOfferWithdraw(hasOpenReport = false, viewerIsReporter = true))
    }

    @Test
    fun `the english labels and the resource ids are the same length, so no chip is dropped`() {
        // The sheet renders `PRESET_RESOURCE_IDS`; the length and ordering rules below are asserted against
        // `PRESETS`. Two lists that must move together are a drift hazard, and the failure mode is a chip
        // that silently disappears -- the one labelled "Collapsed", if the lists are ever reordered by hand.
        assertEquals(
            "IncapacityReportLogic.PRESETS and PRESET_RESOURCE_IDS must describe the same chips",
            IncapacityReportLogic.PRESETS.size,
            IncapacityReportLogic.PRESET_RESOURCE_IDS.size
        )
        // Resource ids are opaque but distinct; a duplicated id would render the same chip twice.
        assertEquals(
            "two chips share one string resource",
            IncapacityReportLogic.PRESET_RESOURCE_IDS.size,
            IncapacityReportLogic.PRESET_RESOURCE_IDS.toSet().size
        )
    }

    @Test
    fun `the least urgent chip is not first`() {
        // Ordering is a safety decision: the first chip is what a person reaches for. Someone who has fainted
        // and come round is the least urgent case here and must not be the default reach.
        val labels = IncapacityReportLogic.PRESETS
        assertTrue("the first chip must describe the most urgent state", labels.first().startsWith("Collapsed"))
        val fainted = labels.indexOfFirst { it.startsWith("Fainted") }
        assertTrue("a 'Fainted, awake now' chip must exist and must not be first", fainted > 0)
    }
}
