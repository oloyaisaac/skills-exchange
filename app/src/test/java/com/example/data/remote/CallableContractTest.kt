package com.example.data.remote

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * R05-P2-06: every callable the app invokes has a typed contract.
 *
 * The client used to build an untyped `Map<String, Any>` at each call site; a renamed or forgotten
 * field only surfaced as a generic server error. These tests check three things:
 *
 *  1. the registry rejects missing, unknown and wrongly typed fields *before* the network call;
 *  2. every `getHttpsCallable("...")` name in the app source is registered;
 *  3. every registered name exists as an exported handler in `functions/src/index.ts`.
 *
 * They are static assertions over source; they cannot prove the deployed server matches the
 * registry. That needs a real deploy (`firebase deploy --only functions`), which this environment
 * does not have, so end-to-end verification remains UNVERIFIED.
 */
@RunWith(JUnit4::class)
class CallableContractTest {

    private fun repoFile(relative: String): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(8) {
            val current = dir ?: error("$relative not found from the test working directory")
            val candidate = File(current, relative)
            if (candidate.exists()) return candidate
            dir = current.parentFile
        }
        throw AssertionError("$relative not found above ${System.getProperty("user.dir")}")
    }

    private fun appSources(): List<File> =
        repoFile("app/src/main/java/com/example").walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()

    @Test
    fun `payload validates required fields`() {
        val payload = CallableContracts.payload(
            "releaseEscrowToWorker",
            "jobId" to "job_1",
            "workerId" to "w_1"
        )
        assertEquals(mapOf("jobId" to "job_1", "workerId" to "w_1"), payload)
    }

    @Test
    fun `temporary availability requires a numeric duration and has no client supplied end time`() {
        assertEquals(
            mapOf("durationMs" to 3_600_000L),
            CallableContracts.payload("setWorkerTemporaryUnavailability", "durationMs" to 3_600_000L)
        )
        try {
            CallableContracts.payload("setWorkerTemporaryUnavailability")
            fail("the pause duration must be required")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("durationMs"))
        }
        try {
            CallableContracts.payload("setWorkerTemporaryUnavailability", "durationMs" to "tomorrow")
            fail("the pause duration must be numeric")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("durationMs"))
        }
        try {
            CallableContracts.payload("setWorkerTemporaryUnavailability", "durationMs" to 60_000L, "unavailableUntil" to 9_999L)
            fail("the client must not choose the server's end timestamp")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("unavailableUntil"))
        }
    }

    @Test
    fun `a missing required field is refused before the call`() {
        try {
            CallableContracts.payload("releaseEscrowToWorker", "jobId" to "job_1")
            fail("a missing workerId must be refused")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("workerId"))
        }
    }

    @Test
    fun `an unknown field is refused instead of sent to the server`() {
        try {
            CallableContracts.payload("getMoMoCollectionStatus", "transactionRef" to "t", "amount" to 5)
            fail("an unregistered field must be refused")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("amount"))
        }
    }

    @Test
    fun `GAP-015 appeal mutations require a stable request id and status reads have typed contracts`() {
        try {
            CallableContracts.payload("appealDispute", "disputeId" to "dispute_01")
            fail("appeal retries must carry a request id")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("requestId"))
        }
        assertEquals(
            mapOf("disputeId" to "dispute_01", "requestId" to "request_001", "grounds" to "A reason that is long enough."),
            CallableContracts.payload(
                "appealDispute",
                "disputeId" to "dispute_01",
                "requestId" to "request_001",
                "grounds" to "A reason that is long enough."
            )
        )
        assertEquals(emptyMap<String, Any>(), CallableContracts.payload("getMyDisputeAppealStatuses"))
        assertEquals(
            mapOf("disputeId" to "dispute_01"),
            CallableContracts.payload("getMyDisputeAppealStatus", "disputeId" to "dispute_01")
        )
    }

    @Test
    fun `GAP-011 receipt history and detail callables have payer-safe typed contracts`() {
        assertEquals(
            mapOf("limit" to 25),
            CallableContracts.payload("getMyPaymentReceiptHistory", "limit" to 25, "cursor" to null)
        )
        assertEquals(
            mapOf("receiptId" to "rcpt_col_12345678"),
            CallableContracts.payload("getMyPaymentReceipt", "receiptId" to "rcpt_col_12345678")
        )
    }

    @Test
    fun `a wrongly typed field is refused`() {
        try {
            // `reason` is required by this contract now, so the fixture supplies a VALID one. Without
            // it the call would be refused for the missing reason and this test would pass for the
            // wrong reason -- the deliberate type error would never be reached.
            CallableContracts.payload(
                "setWorkerActivationStatus",
                "userId" to "u_1",
                "activate" to "yes",
                "reason" to "suspected fraud"
            )
            fail("activate must be a boolean")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("activate"))
        }
    }

    @Test
    fun `null optionals are dropped and real optionals are kept`() {
        assertEquals(
            mapOf("purposeRef" to "ticket_1", "status" to "OPEN"),
            CallableContracts.payload("getDisputesQueue", "purposeRef" to "ticket_1", "status" to "OPEN")
        )
        // The reference is an exact-lookup selector: the contract transports it unchanged, while the
        // callable validates/normalizes the format and performs the equality query server-side.
        assertEquals(
            mapOf("purposeRef" to "ticket_1", "reference" to "dsp-260101-234"),
            CallableContracts.payload("getDisputesQueue", "purposeRef" to "ticket_1", "reference" to "dsp-260101-234")
        )
        // A null optional is dropped, not sent as a null -- but a REQUIRED field stays required.
        assertEquals(
            mapOf("purposeRef" to "ticket_1"),
            CallableContracts.payload("getDisputesQueue", "purposeRef" to "ticket_1", "status" to null)
        )
    }

    @Test
    fun `the disputes queue cannot be opened without a stated purpose`() {
        // The server refuses with NO_PURPOSE and records a DENIED sensitive read when no reason is given,
        // because this queue returns both parties' statements and evidence references. The contract used
        // to declare no `purposeRef` field at all, so `payload()` dropped the reason and the server refused
        // EVERY call -- the admin screen was permanently empty in the shipped app. This test fails if the
        // field is ever removed again.
        try {
            CallableContracts.payload("getDisputesQueue", "status" to "OPEN")
            fail("getDisputesQueue must refuse a payload with no purpose")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("purposeRef"))
        }
    }

    @Test
    fun `SOS queue request requires the desk purpose reference`() {
        val purposeRef = SosIncidentQueue.ADMIN_QUEUE_PURPOSE_REF
        assertEquals(
            mapOf("purposeRef" to purposeRef),
            CallableContracts.payload("getSosQueue", "purposeRef" to purposeRef)
        )
        assertEquals(
            mapOf("purposeRef" to purposeRef, "status" to "ACTIVE"),
            CallableContracts.payload("getSosQueue", "purposeRef" to purposeRef, "status" to "ACTIVE")
        )
        try {
            CallableContracts.payload("getSosQueue")
            fail("getSosQueue must not be sent without a purpose reference")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("purposeRef"))
        }
    }

    @Test
    fun `payloads with no fields are allowed only for callables that take none`() {
        // Requirement 50 changed `exportMyData` from a no-field call to one that carries a requestId, so it
        // is no longer an example of this. `getMyReferralCode` (Requirement 38) genuinely takes nothing:
        // the code is derived server-side from the caller's uid, so a payload with fields would be a sign
        // somebody had started passing an identity in.
        assertEquals(emptyMap<String, Any>(), CallableContracts.payload("getMyReferralCode"))
        try {
            CallableContracts.payload("sendOtp")
            fail("sendOtp requires phoneNumber")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("phoneNumber"))
        }
    }

    @Test
    fun `worker training review request sends no UID or client completion evidence`() {
        assertEquals(emptyMap<String, Any>(), CallableContracts.payload("requestMyWorkerTrainingReview"))
        try {
            CallableContracts.payload("requestMyWorkerTrainingReview", "userId" to "another_worker")
            fail("training review identity must come from Firebase auth")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("userId"))
        }
    }

    @Test
    fun `an unregistered callable name fails loudly`() {
        try {
            CallableContracts.payload("deleteEverything", "x" to 1)
            fail("unknown callables must be refused")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("deleteEverything"))
        }
    }

    @Test
    fun `every call site in the app is registered`() {
        val pattern = Regex("getHttpsCallable\\(\\s*\"([A-Za-z0-9]+)\"")
        val invoked = appSources()
            .flatMap { file -> pattern.findAll(file.readText()).map { it.groupValues[1] }.toList() }
            .toSet()
        assertTrue("expected call sites to be found", invoked.isNotEmpty())
        val unregistered = invoked - CallableContracts.ALL.map { it.name }.toSet()
        assertEquals("callables used without a typed contract: $unregistered", emptySet<String>(), unregistered)
    }

    @Test
    fun `every registered callable is exported by the functions module`() {
        val index = repoFile("functions/src/index.ts").readText()
        val missing = CallableContracts.ALL
            .map { it.name }
            .filter { name -> !index.contains("export const $name") }
        assertEquals("registered callables with no server handler: $missing", emptyList<String>(), missing)
    }

    @Test
    fun `no call site builds a raw map payload any more`() {
        val offenders = appSources().filter { file ->
            val text = file.readText()
            text.contains(".call(mapOf") || Regex("\\.call\\(\\s*payload\\s*\\)").containsMatchIn(text)
        }.map { it.name }
        assertEquals("raw map payloads must go through CallableContracts: $offenders", emptyList<String>(), offenders)
    }
    @Test
    fun `KYC initial submission carries typed evidence only`() {
        val payload = CallableContracts.payload(
            "submitWorkerKyc",
            "photos" to listOf("users/test/guarantors/id.jpg"),
            "dateOfBirth" to "1990-01-01",
            "adultConfirmed" to true
        )
        assertEquals(setOf("photos", "dateOfBirth", "adultConfirmed"), payload.keys)
    }

    @Test
    fun `KYC contract refuses caller owned review status`() {
        try {
            CallableContracts.payload(
                "submitWorkerKyc",
                "photos" to listOf("users/test/guarantors/id.jpg"),
                "dateOfBirth" to "1990-01-01",
                "adultConfirmed" to true,
                "status" to "APPROVED"
            )
            fail("review status is server-owned")
        } catch (expected: CallableContractException) {
            assertTrue(expected.message.orEmpty().contains("status"))
        }
    }

    @Test
    fun `KYC correction requires exact server revision`() {
        val evidence = arrayOf(
            "photos" to listOf("users/test/guarantors/corrected.jpg"),
            "dateOfBirth" to "1990-01-01",
            "adultConfirmed" to true
        )
        try {
            CallableContracts.payload("resubmitWorkerKyc", *evidence)
            fail("correction without revision must not be sent")
        } catch (expected: CallableContractException) {
            assertTrue(expected.message.orEmpty().contains("expectedRevision"))
        }
        val payload = CallableContracts.payload("resubmitWorkerKyc", *evidence, "expectedRevision" to "1:123456789")
        assertEquals("1:123456789", payload["expectedRevision"])
    }

    @Test
    fun `KYC owner state cannot select another account`() {
        assertTrue(CallableContracts.payload("getMyKycSubmissionState").isEmpty())
        try {
            CallableContracts.payload("getMyKycSubmissionState", "uid" to "other")
            fail("account comes only from authentication")
        } catch (expected: CallableContractException) {
            assertTrue(expected.message.orEmpty().contains("uid"))
        }
    }

    @Test
    fun `training state is read only and owner only`() {
        assertTrue(CallableContracts.payload("getMyWorkerTrainingState").isEmpty())
        for (field in listOf("uid", "status", "completedModules")) {
            try {
                CallableContracts.payload("getMyWorkerTrainingState", field to "forged")
                fail("training state cannot accept $field")
            } catch (expected: CallableContractException) {
                assertTrue(expected.message.orEmpty().contains(field))
            }
        }
    }

}
