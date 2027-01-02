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
        // While the job is only a request, the owner is still pricing it; dispatch authorization
        // remains server-owned regardless of the job lifecycle.
        for (status in listOf("REQUESTED", "QUOTED")) {
            val withheld = JobSyncPolicy.withheldFields(status, "QUOTE_PENDING")
            assertFalse("the owner may still price a $status job", "grandTotal" in withheld)
            assertTrue("dispatch consent is always server-owned", withheld.containsAll(JobSyncPolicy.SERVER_ONLY_DISPATCH_FIELDS))
        }
    }

    @Test
    fun `missing or incomplete job locations serialize as no location`() {
        assertTrue(JobSyncPolicy.jobLocationFields(null, null).isEmpty())
        assertTrue(JobSyncPolicy.jobLocationFields(null, 32.5825).isEmpty())
        assertTrue(JobSyncPolicy.jobLocationFields(0.3476, null).isEmpty())
        assertTrue(JobSyncPolicy.jobLocationFields(Double.NaN, 32.5825).isEmpty())
        assertTrue(JobSyncPolicy.jobLocationFields(91.0, 32.5825).isEmpty())
        assertTrue(JobSyncPolicy.jobLocationFields(0.3476, 181.0).isEmpty())
    }

    @Test
    fun `a valid coordinate pair is serialized together`() {
        assertEquals(
            mapOf("latitude" to 0.3476, "longitude" to 32.5825),
            JobSyncPolicy.jobLocationFields(0.3476, 32.5825)
        )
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
    fun `the user identity mirror merges and cannot erase server-owned enforcement markers`() {
        val service = repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val sync = service.substring(
            service.indexOf("suspend fun saveUserIdentity("),
            service.indexOf("suspend fun fetchUserIdentity(")
        )
        assertTrue("profile sync must preserve server-owned account fields", sync.contains("SetOptions.merge()"))
        for (flag in listOf("suspended", "isSuspended", "isRestricted")) {
            assertFalse("the client identity payload must not write legacy hold flag $flag", sync.contains("\"$flag\" to"))
        }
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
    fun `dispatch authorization is absent from the client mirror and filtered from any accidental payload`() {
        val service = repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val sync = service.substring(
            service.indexOf("suspend fun syncJobToFirestore"),
            service.indexOf("suspend fun syncProviderToFirestore")
        )
        assertFalse("the mirror cannot opt the job into dispatch", sync.contains("dispatchEnabled"))

        val forgedClientMap = JobSyncPolicy.SERVER_ONLY_DISPATCH_FIELDS.associateWith { true } +
            mapOf("id" to "job_1", "title" to "Fix the tap")
        val payload = JobSyncPolicy.clientPayload(forgedClientMap, "REQUESTED", "QUOTE_PENDING")
        assertEquals(mapOf("id" to "job_1", "title" to "Fix the tap"), payload)
        assertTrue(JobSyncPolicy.withheldFields("REQUESTED", "QUOTE_PENDING")
            .containsAll(JobSyncPolicy.SERVER_ONLY_DISPATCH_FIELDS))
    }

    @Test
    fun `the owner opt in is routed through the server callable rather than a client document write`() {
        val service = repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val client = service.substringAfter("suspend fun setJobDispatchEnabled(")
            .substringBefore("suspend fun ", missingDelimiterValue = "")
        assertTrue(client.contains("setJobDispatchEnabled"))
        assertTrue(client.contains("getHttpsCallable"))
        assertTrue(client.contains("CallableContracts.payload"))
        assertFalse(client.contains("dispatchEnabled\" to"))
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
