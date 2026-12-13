package com.example

import com.example.data.remote.ReportCategories
import com.example.data.remote.ReportHistoryItem
import com.example.data.remote.ReportHistoryPresentation
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * GAP-007 AC4: the report-history screen's wording, asserted rather than eyeballed.
 *
 * WHY THIS IS A TEST AT ALL. The obvious way to build this screen is a `when (status)` inside the
 * composable. The kotlin-check stubs cannot type-check or execute Compose (see
 * `verification/kotlin-check/README.md`), so wording that lives in a composable is wording nothing in
 * this repository can verify -- and the wording is the entire feature. A person filing a harassment
 * report is reading these sentences to decide whether the platform did anything.
 *
 * The assertions below are mostly about NOT OVERCLAIMING, which is the failure mode a status screen
 * has: "resolved" for a dismissed report, "actioned" when nothing was recorded, an empty list that
 * conflates "you filed nothing" with "we could not reach the server".
 */
class ReportHistoryPresentationTest {

    private fun item(
        status: String,
        outcome: String = "",
        messageRef: Boolean = false,
        jobId: String = "",
        subjectName: String = "A Person",
        subjectUid: String = "uid_1",
        details: String = "they did the thing",
        slaDueAt: Long = 0
    ) = ReportHistoryItem(
        id = "r1",
        subjectUid = subjectUid,
        subjectName = subjectName,
        jobId = jobId,
        category = ReportCategories.HARASSMENT,
        status = status,
        priority = "P1",
        details = details,
        createdAt = 1_000,
        slaDueAt = slaDueAt,
        outcome = outcome,
        messageRef = messageRef
    )

    @Test
    fun `a dismissed report never reads as resolved`() {
        val label = ReportHistoryPresentation.statusLabel(ReportCategories.DISMISSED)
        val next = ReportHistoryPresentation.nextStep(
            status = ReportCategories.DISMISSED,
            isPastFirstResponse = false,
            hasOutcome = true
        )
        // The one claim a dismissal must not make. A person who reads "resolved" about a harassment
        // report that was dismissed has been told something false by their own safety screen.
        //
        // "action taken" is checked as a PHRASE, not as a substring of the whole sentence: the
        // correct copy says "no action taken", and a naive `contains("action taken")` fails on it.
        // This assertion did exactly that in CI, which is a useful reminder that a substring test
        // over prose finds words, not meaning -- the label must not ASSERT action, and the only
        // honest way to state that is the negated form.
        val combined = (label + " " + next).lowercase()
        assertFalse("dismissed must not read as 'resolved' — got '$label' / '$next'", combined.contains("resolved"))
        // Any mention of action must be NEGATED. A substring test cannot tell a claim from its
        // negation -- "no action taken" is the correct copy, and an earlier version of this assertion
        // failed on it in CI.
        assertTrue(
            "any mention of action must be negated — got '$label' / '$next'",
            !combined.contains("action taken") || combined.contains("no action taken")
        )
        assertFalse("dismissed must not say we acted — got '$label' / '$next'", combined.contains("we acted"))
        // ...and it must still read as a DECISION, not as a report that fell on the floor. Otherwise
        // the rational response is to file the same thing again.
        assertTrue(
            "a dismissal should say it was reviewed: '$next'",
            next.lowercase().contains("reviewed")
        )
    }

    @Test
    fun `an unknown status is passed through instead of being coerced to open`() {
        // If the server grows a state this build does not know, showing it raw is honest. Mapping it
        // to OPEN would display a CLOSED report as still waiting, which is the worse error.
        assertEquals("ESCALATED", ReportHistoryPresentation.statusLabel("ESCALATED"))
        assertEquals("ESCALATED", ReportHistoryPresentation.statusLabel(" escalated "))
        assertTrue(
            ReportHistoryPresentation.nextStep("ESCALATED", false, false).lowercase()
                .contains("does not recognise")
        )
    }

    @Test
    fun `an unnamed status does not render as a blank heading`() {
        // A row whose status field is missing must still say something. A blank where the answer
        // goes is worse than a generic word.
        assertEquals("Unknown", ReportHistoryPresentation.statusLabel(""))
        assertEquals("Unknown", ReportHistoryPresentation.statusLabel("   "))
    }

    @Test
    fun `a stale open report says the deadline passed and stays open`() {
        val next = ReportHistoryPresentation.nextStep(
            status = ReportCategories.OPEN,
            isPastFirstResponse = true,
            hasOutcome = false
        )
        assertTrue("should admit the deadline passed: '$next'", next.lowercase().contains("past"))
        assertTrue("should say the report is still open: '$next'", next.lowercase().contains("still open"))
    }

    @Test
    fun `a triaging report is 'being looked at', not 'answered'`() {
        val next = ReportHistoryPresentation.nextStep(ReportCategories.TRIAGING, false, false)
        assertTrue(next.lowercase().contains("looking at"))
        // TRIAGING must not be described as a completed outcome.
        assertFalse(next.lowercase().contains("decision"))
    }

    @Test
    fun `the three empty states are three different sentences`() {
        val signedOut = ReportHistoryPresentation.emptyMessage(isSignedIn = false, hadError = false)
        val failed = ReportHistoryPresentation.emptyMessage(isSignedIn = true, hadError = true)
        val none = ReportHistoryPresentation.emptyMessage(isSignedIn = true, hadError = false)

        assertEquals("the three empty states must be distinct", 3, setOf(signedOut, failed, none).size)
        // "You filed nothing" must not be said when the truth is "we could not reach the server".
        assertFalse(none, failed.lowercase().contains("have not filed"))
        assertTrue(none, failed.lowercase().contains("could not"))
        // ...and a signed-out person is told to sign in, not that they reported nothing.
        assertTrue(signedOut, signedOut.lowercase().contains("sign in"))
    }

    @Test
    fun `a message report names the job rather than the account`() {
        // "A message" with no job is not something a person can place a week later. The job id is the
        // only locator the server stores for a message report.
        val line = ReportHistoryPresentation.subjectLine(
            item(ReportCategories.OPEN, messageRef = true, jobId = "job_42")
        )
        assertTrue("should name the job: '$line'", line.contains("job_42"))
        assertTrue("should say it was a message: '$line'", line.lowercase().contains("message"))
    }

    @Test
    fun `an account report falls back honestly when the name is missing`() {
        // subjectName is what the caller sent and the server truncated; it can be empty for a report
        // filed against an id alone. It must not render as a blank line or as "null".
        val withName = ReportHistoryPresentation.subjectLine(item(ReportCategories.OPEN))
        assertEquals("A Person", withName)

        val noName = ReportHistoryPresentation.subjectLine(
            item(ReportCategories.OPEN, subjectName = "", subjectUid = "uid_9")
        )
        assertTrue("should name the account: '$noName'", noName.contains("uid_9"))
        assertFalse(noName.contains("null"))
    }

    @Test
    fun `the first-response clock only counts for a report nobody closed`() {
        // A closed report is done; its deadline is history, not a live warning. A TRIAGING report is
        // still expected to reach the person, so its clock keeps running.
        val now = 5_000_000L
        assertTrue(item(ReportCategories.OPEN, slaDueAt = now - 1).isPastFirstResponseAt(now))
        assertTrue(item(ReportCategories.TRIAGING, slaDueAt = now - 1).isPastFirstResponseAt(now))
        assertFalse(item(ReportCategories.ACTIONED, slaDueAt = now - 1).isPastFirstResponseAt(now))
        assertFalse(item(ReportCategories.DISMISSED, slaDueAt = now - 1).isPastFirstResponseAt(now))
        // A missing deadline (0) is not "overdue since 1970".
        assertFalse(item(ReportCategories.OPEN, slaDueAt = 0).isPastFirstResponseAt(now))
    }

    @Test
    fun `every category the server accepts has a label a person can read`() {
        // Walks the shared vocabulary, so adding a server category without a label fails here rather
        // than showing a raw enum on the safety screen.
        for (category in ReportCategories.ALL) {
            val label = ReportHistoryPresentation.categoryLabel(category)
            assertTrue("$category has no human label", label.isNotBlank())
            assertFalse(
                "$category renders as its raw server token",
                label == category
            )
        }
    }
}
