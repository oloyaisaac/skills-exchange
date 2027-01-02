package com.example.util

import com.example.data.db.JobStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * N4: the job status vocabularies did not agree, so no live job could change status.
 *
 * These tests describe the defect in executable form: the values the app actually stores and sends
 * must resolve to a real [JobStatus], and unknown values must still fail closed.
 */
class JobStatusVocabularyTest {

    @Test
    fun `the stored creation value 'Requested' resolves instead of blocking every transition`() {
        // This is exactly what addJobPost writes. JobStatus.fromValue("Requested") is null, which
        // is why the kanban's Next button did nothing at all.
        assertNull(JobStatus.fromValue("Requested"))
        assertEquals(JobStatus.POSTED, JobStatusVocabulary.canonical("Requested"))
    }

    @Test
    fun `every label the kanban sends resolves to a canonical status`() {
        // JobPipelineKanban's `nextStatus` mapping: Requested -> Accepted -> In Progress -> Review.
        assertEquals(JobStatus.POSTED, JobStatusVocabulary.canonical("Requested"))
        assertEquals(JobStatus.ACCEPTED, JobStatusVocabulary.canonical("Accepted"))
        assertEquals(JobStatus.IN_PROGRESS, JobStatusVocabulary.canonical("In Progress"))
        assertEquals(JobStatus.COMPLETED, JobStatusVocabulary.canonical("Review"))
    }

    @Test
    fun `canonical values round-trip so the normaliser is idempotent`() {
        for (status in JobStatus.entries) {
            assertEquals(status, JobStatusVocabulary.canonical(status.value))
            assertEquals(status, JobStatusVocabulary.canonical(status.value.lowercase()))
        }
    }

    @Test
    fun `an unknown or blank status still fails closed`() {
        assertNull(JobStatusVocabulary.canonical(null))
        assertNull(JobStatusVocabulary.canonical(""))
        assertNull(JobStatusVocabulary.canonical("   "))
        assertNull(JobStatusVocabulary.canonical("Accepted-ish"))
        assertNull(JobStatusVocabulary.canonical("PWNED"))
    }

    @Test
    fun `display labels keep old rows recognisable to the board`() {
        assertEquals("Requested", JobStatusVocabulary.displayLabel("Requested"))
        assertEquals("Accepted", JobStatusVocabulary.displayLabel("ACCEPTED"))
        assertEquals("In Progress", JobStatusVocabulary.displayLabel("IN_PROGRESS"))
        assertEquals("Completed", JobStatusVocabulary.displayLabel("Review"))
        // Unknown data is surfaced, not hidden behind a friendly default.
        assertEquals("Something odd", JobStatusVocabulary.displayLabel("Something odd"))
    }

    @Test
    fun `the value sent to Firestore matches the rules vocabulary`() {
        // firestore.rules authorises job updates from 'REQUESTED' and only accepts specific
        // targets. Sending the local label would be rejected by the deployed rules.
        assertEquals("REQUESTED", JobStatusVocabulary.firestoreValue("Requested"))
        assertEquals("ACCEPTED_FUNDED", JobStatusVocabulary.firestoreValue("Accepted"))
        assertEquals("IN_PROGRESS", JobStatusVocabulary.firestoreValue("In Progress"))
        assertEquals("COMPLETED", JobStatusVocabulary.firestoreValue("Review"))
        assertEquals("RELEASED", JobStatusVocabulary.firestoreValue("PAYMENT_RELEASED"))
        assertEquals("DISPUTED", JobStatusVocabulary.firestoreValue("Disputed"))
        assertEquals("QUOTED", JobStatusVocabulary.firestoreValue("QUOTING"))
        assertEquals("CANCELLED", JobStatusVocabulary.firestoreValue("Cancelled"))
    }

    @Test
    fun `an expired job is not reported to Firestore as cancelled`() {
        // REM-110: EXPIRED used to map to "CANCELLED", which is lossy in both directions -- the server
        // could not tell, for any job, whether the resident withdrew it or whether it simply ran out of
        // time. Those have opposite implications for the resident's reliability record and for whether
        // the job may be reposted, and `firestore.rules` already treats them as distinct terminal states.
        //
        // This assertion is the one that was missing: the table above covered six mappings and EXPIRED
        // was not among them, so the collapse was never asserted either way.
        assertEquals("EXPIRED", JobStatusVocabulary.firestoreValue("Expired"))
        assertNotEquals(
            JobStatusVocabulary.firestoreValue("Expired"),
            JobStatusVocabulary.firestoreValue("Cancelled"),
            "an expiry and a cancellation must be distinguishable server-side"
        )
    }

    @Test
    fun `every pre-hire status maps to a value the dispatcher accepts`() {
        // REM-109: the dispatcher's allowlist named only the LOCAL spelling (POSTED/QUOTING) while the
        // app writes REQUESTED/QUOTED, so dispatch never fired for a real job. This is the client-side
        // half of that guarantee; scripts/check_job_status_vocabulary_agreement.mjs is the CI half, so
        // the two cannot drift apart without one of them failing.
        //
        // Kept as a list rather than a loop over all entries because the set of PRE-HIRE states is a
        // policy statement, not a derivation: adding a state to the enum must not silently become
        // dispatchable.
        val preHire = listOf("Requested", "Quoted")
        for (status in preHire) {
            assertTrue(
                "a pre-hire status '$status' mapped to an empty Firestore value",
                JobStatusVocabulary.firestoreValue(status).isNotBlank()
            )
        }
        assertEquals("REQUESTED", JobStatusVocabulary.firestoreValue("Requested"))
        assertEquals("QUOTED", JobStatusVocabulary.firestoreValue("Quoted"))
    }
}
