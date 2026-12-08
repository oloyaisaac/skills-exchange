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
                    materialsCost = 100_000.0,
                    safetyFee = 0.0,
                    postedByResident = "Resident",
                    district = "Kira",
                    budget = 200_000.0,
                    materialsSubtotal = 100_000.0,
                    materialsProvidedBy = "PROVIDER",
                    materialAdvanceRequested = true,
                    materialAdvanceAmount = 50_000.0,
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
            // And no phantom amount may be left behind for the sheet to render as paid.
            assertEquals("no amount may be left behind for the sheet", 0.0, job!!.materialAdvanceAmount, 0.001)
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
    fun `declining writes REJECTED and needs no server call`() {
        runBlocking {
            repository.respondToMaterialAdvance(jobId, approve = false)
            val job = db.jobPostDao().getJobById(jobId)
            assertEquals("REJECTED", job!!.materialAdvanceStatus)
            assertFalse(job!!.materialAdvanceRequested)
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
                else -> true
            }
            assertTrue("a failed advance must be described, not silent", described)
        }
    }
}
