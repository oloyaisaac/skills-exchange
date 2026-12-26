package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.remote.FirebaseService
import com.example.data.remote.SosIncidentQueue
import com.example.data.remote.SosIncidentQueueResponse
import com.example.data.remote.SosQueueCallResult
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** REM-082: the admin desk receives server-only incidents and sends its audited purpose reference. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SosAdminQueueTest {
    private lateinit var db: AppDatabase

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `server-only incident reaches admin queue using the desk purpose`() = runBlocking {
        val serverOnly = SosIncidentQueue.fromServerRecord(
            mapOf(
                "id" to "sos_raised_on_another_phone",
                "jobId" to "job_raised_on_another_phone",
                "postedByUid" to "raiser_uid",
                "assignedProviderUid" to "provider_uid",
                "status" to "ACTIVE",
                "latitude" to 0.35,
                "longitude" to 32.55,
                "district" to "Kira",
                "raisedAt" to 1_700_000_000_000L
            )
        )
        var requestedPurpose: String? = null
        val repository = SkillsExchangeRepository(
            db = db,
            firebaseService = FirebaseService(),
            sosQueueReader = { purposeRef ->
                requestedPurpose = purposeRef
                SosQueueCallResult.Success(
                    SosIncidentQueueResponse(incidents = listOf(serverOnly), mayBeTruncated = false)
                )
            }
        )

        val snapshot = repository.getAdminSosQueueSnapshot(SosIncidentQueue.ADMIN_QUEUE_PURPOSE_REF)

        assertEquals(SosIncidentQueue.ADMIN_QUEUE_PURPOSE_REF, requestedPurpose)
        assertEquals(listOf("sos_raised_on_another_phone"), snapshot.incidents.map { it.id })
        assertTrue(snapshot.incidents.single().firestoreMirrored)
        assertNull(snapshot.warning)
    }
}
