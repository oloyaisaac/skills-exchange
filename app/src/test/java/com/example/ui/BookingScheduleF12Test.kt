package com.example.ui

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * F-12.1 / F-12.2 (Booking and Scheduling): the request sheet collected a date and a time, showed
 * neither at the confirmation step, and let "Scheduled" mean nothing.
 *
 * Two defects, both invisible from the screen that caused them:
 *
 *  1. The review step rendered `ReviewRow("Scheduled", if (scheduledAt > 0) "yes" else "as soon as
 *     possible")`. A user who picked Tuesday at 09:00 confirmed a sentence that said "yes". Nothing
 *     in the app renders `scheduledAt` afterwards either -- it is written to Room, mirrored to
 *     Firestore, and never read by a client surface or by the backend -- so a wrong day could not be
 *     noticed at any point in the flow.
 *  2. `urgencies` offers "Today", "This Week" and "Scheduled", and step 2 (the step that owns the
 *     pickers) had `canContinue = true` for any input. A user could post a request that announces
 *     itself as scheduled while carrying no moment at all.
 *
 * These are static assertions over the source, in the same style as `UploadEvidenceContractTest`:
 * the sheet is Compose and the JVM task has no device, and what needs pinning is that the display
 * names the moment and that the promise has a condition behind it.
 */
@RunWith(JUnit4::class)
class BookingScheduleF12Test {

    private val drawerSource: String by lazy {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(8) {
            val current = dir ?: error("QuickRequestDrawer.kt not found")
            val candidate = File(
                current,
                "app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt"
            )
            if (candidate.exists()) return@lazy candidate.readText()
            dir = current.parentFile
        }
        error("QuickRequestDrawer.kt not found from ${System.getProperty("user.dir")}")
    }

    @Test
    fun `the confirmation names the scheduled moment, not the word yes`() {
        // The old row is the defect: a bare "yes" told the user nothing they could check.
        assertFalse(
            "the review step still reduces the chosen time to a bare 'yes'",
            drawerSource.contains("""ReviewRow("Scheduled", if (scheduledAt > 0) "yes" else "as soon as possible")""")
        )
        assertTrue(
            "the review step no longer renders a formatted scheduled moment",
            drawerSource.contains("""ReviewRow("Scheduled", scheduledDisplay)""")
        )
        // A formatted date must actually be a pattern, not just the epoch number.
        assertTrue(
            "the scheduled moment is not formatted for a human",
            drawerSource.contains("DateTimeFormatter.ofPattern(")
        )
    }

    @Test
    fun `a scheduled time in the past is called out before posting`() {
        assertTrue(
            "the sheet no longer warns when the chosen time has already passed",
            drawerSource.contains("scheduledInPast")
        )
        assertTrue(
            "the past-time warning has no user-facing sentence",
            drawerSource.contains("That time has already passed")
        )
        // The warning must be derived from the value being submitted, in the same place.
        assertTrue(
            "scheduledInPast is not computed from scheduledAt",
            Regex("""val scheduledInPast\s*=\s*scheduledAt\s+in""").containsMatchIn(drawerSource)
        )
    }

    @Test
    fun `choosing the Scheduled urgency requires a time`() {
        // Step 2 owns the date and time pickers, so that is where the condition belongs.
        val step2Guard = Regex("""2\s*->\s*urgency\s*!=\s*"Scheduled"\s*\|\|\s*scheduledAt\s*>\s*0""")
        assertTrue(
            "step 2 no longer requires a scheduled moment when the urgency says Scheduled",
            step2Guard.containsMatchIn(drawerSource)
        )
        assertFalse(
            "step 2 accepts any input again",
            Regex("""2\s*->\s*true""").containsMatchIn(drawerSource)
        )
    }

    /**
     * The value the user confirms is the value that is posted. `onPostJob` receives the same
     * `scheduledAt` the review row describes, so a formatter that drifted from the submitted value
     * would be caught here rather than by a user noticing a different day.
     */
    @Test
    fun `the reviewed time and the submitted time are the same value`() {
        val scheduledAtDeclaration = Regex("""val scheduledAt\s*=\s*when""").containsMatchIn(drawerSource)
        assertTrue("scheduledAt is no longer computed once from the pickers", scheduledAtDeclaration)
        assertTrue(
            "the submitted call no longer passes scheduledAt",
            Regex("""onPostJob\([\s\S]{0,1200}?scheduledAt,""").containsMatchIn(drawerSource)
        )
    }
}
