package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * PAY-004: a 50% materials advance is a real payout, so the client may never claim one happened.
 *
 * The defect this pins: `respondToMaterialAdvance(approve = true)` wrote
 * `materialAdvanceStatus = "DISBURSED"`, `materialAdvanceAmount = 0.0` and a hard-coded receipt id
 * into Room, then posted a chat message saying the money had reached the worker's MoMo wallet. No
 * server call was made. `EscrowAndProofSheet` renders "✅ 50% Advance Disbursed … Receipt upload
 * verified." straight from that flag, and `createMoMoMaterialAdvance` -- the only code that can
 * actually pay -- had no client caller at all.
 *
 * In this test environment there is no Firebase instance, so the callable cannot succeed. That is
 * precisely the interesting case: an unreachable payment service must leave the job NOT disbursed.
 * If the old implementation were still in place, these assertions would fail, because it marked the
 * advance DISBURSED regardless.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class MaterialAdvancePaymentTest {

    private lateinit var db: AppDatabase
    private lateinit var repository: SkillsExchangeRepository

    private val jobId = "job_advance_1"

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = SkillsExchangeRepository(db, FirebaseService())
        runBlocking {
            db.jobPostDao().insertJob(
                JobPostEntity(
                    id = jobId,
                    title = "Rewire sockets",
                    // The ten fields below have no default: `JobPostEntity` carries no sensible guess
                    // for a category, a status or a timestamp, and `check_entity_constructors` fails the
                    // build rather than letting a fixture invent one.
                    category = "ELECTRICAL",
                    description = "Replace sockets in the sitting room",
                    urgency = "NORMAL",
                    status = "IN_PROGRESS",
                    // FK to `service_providers.id`. This test never reads the assignment, so the
                    // truthful fixture is "no provider assigned" -- inserting a catalogue row just to
                    // satisfy the constraint would invent a provider the test does not otherwise use.
                    assignedProviderId = null,
                    assignedProviderName = "Worker A",
                    createdTimestamp = 1_700_000_000_000,
                    estimatedHours = 2.0,
                    materialsCostMinor = 10000000L,
                    safetyFeeMinor = 0L,
                    postedByResident = "Resident",
                    district = "Kira",
                    budgetMinor = 20000000L,
                    materialsSubtotalMinor = 10000000L,
                    materialsProvidedBy = "PROVIDER",
                    materialAdvanceRequested = true,
                    materialAdvanceAmountMinor = 5000000L,
                    materialAdvanceStatus = "REQUESTED"
                )
            )
        }
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `approving an advance never fabricates a DISBURSED state when the payout cannot be reached`() {
        runBlocking {
            repository.respondToMaterialAdvance(jobId, approve = true)
            val job = db.jobPostDao().getJobById(jobId)

            // The core assertion. "DISBURSED" may only ever be written from a server verdict.
            assertNotEquals(
                "an advance the server never confirmed must not read as DISBURSED",
                "DISBURSED",
                job?.materialAdvanceStatus
            )
            // The request survives as retryable rather than being turned into a decision the
            // resident never made. A failed payout is not a rejection.
            assertEquals("REQUESTED", job!!.materialAdvanceStatus)
            assertTrue(
                "the worker's request stays open so it can be retried",
                job!!.materialAdvanceRequested
            )
            // A failed/ambiguous response must not erase the requested historical amount.
            assertEquals(5_000_000L, job!!.materialAdvanceAmountMinor)
        }
    }

    @Test
    fun `approving an advance does not invent a receipt id`() {
        runBlocking {
            repository.respondToMaterialAdvance(jobId, approve = true)
            val job = db.jobPostDao().getJobById(jobId)
            assertEquals(
                "no receipt may be fabricated locally",
                "",
                job!!.materialAdvanceReceiptUrl
            )
        }
    }

    @Test
    fun `add-on and advance requests persist only exactly representable minor-unit amounts`() {
        runBlocking {
            repository.requestEmergencyAddon(jobId, 12.34, "Exact fitting cost")
            var job = db.jobPostDao().getJobById(jobId)!!
            assertEquals(1_234L, job.emergencyAddonAmountMinor)
            assertEquals("Exact fitting cost", job.emergencyAddonReason)

            // 12.345 major units cannot be represented in hundredths. The request must not round
            // to 12.35 and overwrite the already persisted exact request.
            repository.requestEmergencyAddon(jobId, 12.345, "Must be rejected")
            job = db.jobPostDao().getJobById(jobId)!!
            assertEquals(1_234L, job.emergencyAddonAmountMinor)
            assertEquals("Exact fitting cost", job.emergencyAddonReason)

            // Approval changes state, not the amount or reason that the resident reviewed.
            repository.respondToEmergencyAddon(jobId, approve = true)
            job = db.jobPostDao().getJobById(jobId)!!
            assertEquals("APPROVED", job.emergencyAddonStatus)
            assertEquals(1_234L, job.emergencyAddonAmountMinor)
            assertEquals("Exact fitting cost", job.emergencyAddonReason)

            repository.requestMaterialAdvance(jobId, 12.34)
            job = db.jobPostDao().getJobById(jobId)!!
            assertEquals(1_234L, job.materialAdvanceAmountMinor)

            repository.requestMaterialAdvance(jobId, 12.345)
            job = db.jobPostDao().getJobById(jobId)!!
            assertEquals(1_234L, job.materialAdvanceAmountMinor)
        }
    }

    @Test
    fun `declining writes REJECTED and needs no server call`() {
        runBlocking {
            repository.respondToMaterialAdvance(jobId, approve = false)
            val job = db.jobPostDao().getJobById(jobId)
            assertEquals("REJECTED", job!!.materialAdvanceStatus)
            assertFalse(job!!.materialAdvanceRequested)
            assertEquals("a rejected request retains its amount for review", 5_000_000L, job!!.materialAdvanceAmountMinor)
        }
    }

    @Test
    fun `a failed approval leaves a message the worker can read rather than silent success`() {
        runBlocking {
            val outcome = repository.respondToMaterialAdvance(jobId, approve = true)
            // The failure path must produce words, not a swallowed exception: the resident needs to
            // know the money did not move, and the worker must not be told that it did.
            val described = when (outcome) {
                is com.example.data.remote.MaterialAdvanceResult.Failed -> outcome.message.isNotBlank()
                is com.example.data.remote.MaterialAdvanceResult.Unconfirmed -> outcome.message.isNotBlank()
                is com.example.data.remote.MaterialAdvanceResult.Pending -> outcome.message.isNotBlank()
                is com.example.data.remote.MaterialAdvanceResult.Disbursed -> true
            }
            assertTrue("a failed advance must be described, not silent", described)
        }
    }
}
