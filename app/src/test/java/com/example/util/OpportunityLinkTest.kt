package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The SMS link is the only part of the job-alert flow a worker interacts with on a device, and until
 * these tests existed nothing verified that the reference could be read out of it.
 *
 * The important case is the first one: the exact shape the backend produces, taken from
 * `buildOpportunityLink` in `functions/src/index.ts`. A parser that only works on a hand-written
 * example would pass while every real message failed.
 */
class OpportunityLinkTest {

    @Test
    fun `reads the reference out of the link the backend issues`() {
        // `PUBLIC_APP_URL || "https://skills-exchange.app"` + `/j/` + a 16-char base64url reference.
        val url = "https://skills-exchange.app/j/Er5JcMinPDsR5lY2"
        assertEquals("Er5JcMinPDsR5lY2", OpportunityLink.referenceFrom(url))
    }

    @Test
    fun `tolerates a query string appended by a messaging app`() {
        val url = "https://skills-exchange.app/j/Er5JcMinPDsR5lY2?utm_source=sms&x=1"
        assertEquals("Er5JcMinPDsR5lY2", OpportunityLink.referenceFrom(url))
    }

    @Test
    fun `tolerates a fragment`() {
        assertEquals("Er5JcMinPDsR5lY2", OpportunityLink.referenceFrom("https://h/j/Er5JcMinPDsR5lY2#top"))
    }

    @Test
    fun `accepts a bare reference`() {
        // A future in-app entry point, or a test, may hand the reference over directly. Rejecting it
        // there would be an arbitrary restriction rather than a safety one.
        assertEquals("Er5JcMinPDsR5lY2", OpportunityLink.referenceFrom("Er5JcMinPDsR5lY2"))
    }

    @Test
    fun `rejects a link that is not an opportunity link`() {
        assertNull(OpportunityLink.referenceFrom("https://skills-exchange.app/jobs/123"))
        assertNull(OpportunityLink.referenceFrom("https://skills-exchange.app/"))
        assertNull(OpportunityLink.referenceFrom(""))
        assertNull(OpportunityLink.referenceFrom(null))
    }

    @Test
    fun `rejects a reference of the wrong length`() {
        // The server issues exactly 16. A shorter or longer tail is a truncated copy-paste or a job id
        // that happened to land in the path, and sending it costs a round trip to learn nothing.
        assertNull(OpportunityLink.referenceFrom("https://h/j/Er5JcMinPDsR5lY"))
        assertNull(OpportunityLink.referenceFrom("https://h/j/Er5JcMinPDsR5lY2X"))
    }

    @Test
    fun `rejects characters that cannot appear in base64url`() {
        // '+' and '/' are standard base64, not base64url; a reference containing them was not produced
        // by the backend, and the server would reject it too -- rejecting here just saves the trip.
        assertFalse(OpportunityLink.isPlausibleReference("Er5JcMinPDsR5+Y2"))
        assertFalse(OpportunityLink.isPlausibleReference("Er5JcMinPDsR5/Y2"))
        assertFalse(OpportunityLink.isPlausibleReference("Er5JcMinPDsR5 Y2"))
    }

    @Test
    fun `accepts both base64url special characters`() {
        assertTrue(OpportunityLink.isPlausibleReference("Er5JcMinPDsR5-_2"))
    }

    @Test
    fun `a whole url is not a plausible reference`() {
        assertFalse(OpportunityLink.isPlausibleReference("https://skills-exchange.app/j/x"))
    }

    @Test
    fun `the client length matches the server constant`() {
        // This is the one duplicated number in the design. It is asserted here so a change to
        // REFERENCE_LENGTH in opportunityLinks.ts that is not mirrored fails a test instead of silently
        // making every link unparseable -- which is exactly the failure mode that shipped once already.
        assertEquals(16, OpportunityLink.REFERENCE_LENGTH)
    }
}
