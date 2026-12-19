package com.example.data.remote

import com.example.util.CustomerMatchingState
import com.example.util.CustomerMatchingStateReader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
    fun `local request labels use the same cloud status when filtering the payload`() {
        val price = mapOf("budget" to 50000, "grandTotal" to 55000, "laborTotal" to 50000, "materialsSubtotal" to 5000)
        for (status in listOf("Requested", "REQUESTED", "Quoted", "QUOTED", "QUOTING")) {
            val payload = JobSyncPolicy.clientPayload(price, status, "QUOTE_PENDING")
            assertEquals("all quote fields survive for $status", price, payload)
        }
        for (status in listOf("Accepted", "ACCEPTED_FUNDED", "IN_PROGRESS", "unknown")) {
            assertTrue("price withheld for $status", JobSyncPolicy.clientPayload(price, status, "QUOTE_PENDING").isEmpty())
        }
        assertTrue(JobSyncPolicy.clientPayload(price, "Requested", "FUNDS_LOCKED_IN_ESCROW").isEmpty())
    }

    @Test
    fun `price fields are withheld after a prompt or funding even with stale request status`() {
        for (escrow in listOf("DEPOSIT_PROMPTED", "FUNDS_LOCKED_IN_ESCROW", "RELEASED_TO_WORKER")) {
            assertTrue("grandTotal withheld for $escrow", "grandTotal" in JobSyncPolicy.withheldFields("REQUESTED", escrow))
        }
    }

    @Test
    fun `the job mirror merges and never carries the doorstep PIN`() {
        val service = repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val sync = service.substring(
            service.indexOf("suspend fun syncJobToFirestore"),
            service.indexOf("suspend fun syncProviderToFirestore")
        )
        assertTrue("the client payload is filtered", sync.contains("JobSyncPolicy.clientPayload"))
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

    @Test
    fun `the job mirror opts the job into dispatch`() {
        // The dispatcher matches only a job whose document says `dispatchEnabled === true`, and
        // CustomerMatchingStateReader otherwise renders "Turn on matching to have workers near you
        // contacted" -- a control that does not exist anywhere in the app. Nothing wrote the field, so
        // every job this app created was silently excluded from dispatch while its own card claimed it
        // was waiting. This pins the write, in the one place the mirror is built.
        val service = repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val sync = service.substring(
            service.indexOf("suspend fun syncJobToFirestore"),
            service.indexOf("suspend fun syncProviderToFirestore")
        )
        assertTrue(
            "the job mirror must write dispatchEnabled, or no job is ever matched",
            sync.contains("\"dispatchEnabled\" to true")
        )
        // Whatever the mirror sends must survive the client-write policy: a field withheld here would be
        // written by a payload that never arrives.
        val payload = JobSyncPolicy.clientPayload(
            mapOf("id" to "job_1", "title" to "Fix the tap", "dispatchEnabled" to true),
            "REQUESTED",
            "QUOTE_PENDING"
        )
        assertTrue("the opt-in survives clientPayload", payload["dispatchEnabled"] == true)
    }

    @Test
    fun `an unset dispatch opt-in is reported to the customer instead of a fake search`() {
        // The counterpart: if the flag is ever missing again, the reader must NOT claim the job is
        // searching. That state is what turned a silent dispatch failure into a lie about progress.
        val notDispatched = CustomerMatchingStateReader.read(
            status = "REQUESTED",
            assignedProviderUid = null,
            assignedProviderName = null,
            dispatchEnabled = false,
            dispatchOutcome = null
        )
        assertEquals(CustomerMatchingState.NotDispatched, notDispatched)

        val searching = CustomerMatchingStateReader.read(
            status = "REQUESTED",
            assignedProviderUid = null,
            assignedProviderName = null,
            dispatchEnabled = true,
            dispatchOutcome = null
        )
        assertEquals(CustomerMatchingState.Searching, searching)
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
