package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * R07-P2-03: the client never writes money state the server owns.
 *
 * The rules pin these fields; this test pins the client half, so a job mirror cannot be rejected (or,
 * worse, accepted) because the two halves disagree about who owns `escrowStatus`.
 */
class JobSyncPolicyTest {

    private val basePayload = mapOf(
        "id" to "job_1",
        "title" to "Fix the tap",
        "status" to "COMPLETED",
        "escrowStatus" to "PROOF_SUBMITTED",
        "grandTotal" to 55000,
        "budget" to 50000
    )

    @Test
    fun `terminal escrow outcomes are withheld from the client payload`() {
        for (status in JobSyncPolicy.SERVER_ONLY_ESCROW_STATUSES) {
            assertTrue(
                "escrowStatus must be withheld for $status",
                "escrowStatus" in JobSyncPolicy.withheldFields("COMPLETED", status)
            )
            val payload = JobSyncPolicy.clientPayload(
                basePayload + ("escrowStatus" to status),
                "RELEASED",
                status
            )
            assertFalse(payload.containsKey("escrowStatus"))
            assertTrue("the harmless fields are still sent", payload.containsKey("title"))
        }
    }

    @Test
    fun `a non-terminal escrow state is still mirrored`() {
        for (status in listOf("QUOTE_PENDING", "DEPOSIT_PROMPTED", "WORK_IN_PROGRESS", "PROOF_SUBMITTED")) {
            assertFalse(
                "escrowStatus must stay client-mirrored for $status",
                "escrowStatus" in JobSyncPolicy.withheldFields("ACCEPTED_FUNDED", status)
            )
            assertTrue(JobSyncPolicy.clientPayload(basePayload, "ACCEPTED_FUNDED", status).containsKey("escrowStatus"))
        }
    }

    @Test
    fun `priced amounts are withheld once the job is funded`() {
        for (status in listOf("ACCEPTED_FUNDED", "IN_PROGRESS", "COMPLETED", "RELEASED", "DISPUTED")) {
            val withheld = JobSyncPolicy.withheldFields(status, "FUNDS_LOCKED_IN_ESCROW")
            assertTrue("grandTotal withheld for $status", "grandTotal" in withheld)
            assertTrue("budget withheld for $status", "budget" in withheld)
        }
        // While the job is only a request, the owner is still pricing it.
        assertTrue(JobSyncPolicy.withheldFields("REQUESTED", "QUOTE_PENDING").isEmpty())
        assertTrue(JobSyncPolicy.withheldFields("QUOTED", "QUOTE_PENDING").isEmpty())
    }

    @Test
    fun `legacy requested spelling maps to the rules create state without opening unknown states`() {
        assertEquals("REQUESTED", JobSyncPolicy.remoteStatus("Requested"))
        assertEquals("REQUESTED", JobSyncPolicy.remoteStatus("REQUESTED"))
        assertEquals("Accepted", JobSyncPolicy.remoteStatus("Accepted"))
        assertTrue(JobSyncPolicy.withheldFields("Requested", "QUOTE_PENDING").isEmpty())
        assertTrue("grandTotal" in JobSyncPolicy.withheldFields("Requested", "FUNDS_LOCKED_IN_ESCROW"))
        assertTrue("grandTotal" in JobSyncPolicy.withheldFields("Accepted", "QUOTE_PENDING"))
    }

    @Test
    fun `only safe consistent whole shilling prices can be sent for editable jobs`() {
        val fields = JobSyncPolicy.validatedPriceFields(27_506.0, 25_005.0, 0.0, 2_501.0, 27_506.0)!!
        assertEquals(mapOf("budget" to 27506L, "laborTotal" to 25005L, "materialsSubtotal" to 0L,
            "platformFee" to 2501L, "grandTotal" to 27506L), fields)
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 1.5, 0.0, 0.0, 2.0))
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 1.0, -1.0, 0.0, 1.0))
        assertNull(JobSyncPolicy.validatedPriceFields(Double.NaN, 1.0, 0.0, 0.0, 1.0))
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 0.0, 0.0, 0.0, 0.0))
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 5.0, 0.0, 0.0, 5.0))
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 5.0, 0.0, 1.0, 5.0))
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 9_007_199_254_740_992.0, 0.0, 0.0, 1.0))
        assertNull(JobSyncPolicy.validatedPriceFields(1.0, 9_007_199_254_740_991.0, 0.0, 900_719_925_474_099.0, 9_007_199_254_740_991.0))
    }

    @Test
    fun `the job mirror merges and never carries the doorstep PIN`() {
        val service = repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val sync = service.substring(
            service.indexOf("suspend fun syncJobToFirestore"),
            service.indexOf("suspend fun syncProviderToFirestore")
        )
        assertTrue("the client payload is filtered", sync.contains("JobSyncPolicy.clientPayload"))
        assertTrue("the status vocabulary is normalized", sync.contains("JobSyncPolicy.remoteStatus"))
        assertTrue("editable prices require validation", sync.contains("JobSyncPolicy.validatedPriceFields"))
        assertTrue("validated quote components are included", sync.contains("+ priceFields"))
        assertTrue("a merge keeps server-owned fields", sync.contains("SetOptions.merge()"))
        assertFalse("the PIN is never written to the job document", sync.contains("\"doorstepPin\""))
        assertFalse("the PIN hash is never written by the client", sync.contains("doorstepPinHash"))
    }

    @Test
    fun `the rules and the client agree on the server-only escrow states`() {
        val rules = repoFile("firestore.rules").readText()
        for (status in JobSyncPolicy.SERVER_ONLY_ESCROW_STATUSES - setOf("REFUND_PENDING", "REFUNDED")) {
            assertFalse(
                "the rules must not let a client write $status",
                rules.substringAfter("function escrowTransitionAllowed()")
                    .substringBefore("}")
                    .contains(status)
            )
        }
    }

    private fun repoFile(relative: String): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            if (File(dir, "settings.gradle.kts").exists()) return File(dir, relative)
            dir = dir.parentFile
        }
        return File(relative)
    }
}
