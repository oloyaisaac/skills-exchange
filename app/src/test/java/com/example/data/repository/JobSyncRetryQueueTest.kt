package com.example.data.repository

import android.content.Context
import android.net.Uri
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.JobPhotoUploadEntity
import com.example.data.db.JobPostEntity
import com.example.data.db.JobStatus
import com.example.data.db.PendingActionEntity
import com.example.data.remote.JobStatusWriteResult
import java.io.File
import java.util.UUID
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** A2-L: durable job/photo recovery and compare-and-set status retry behavior. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class JobSyncRetryQueueTest {

    private lateinit var context: Context
    private lateinit var dbName: String
    private lateinit var db: AppDatabase

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        dbName = "a2l-${UUID.randomUUID()}.db"
        db = openDatabase()
    }

    @After
    fun tearDown() {
        if (::db.isInitialized) runCatching { db.close() }
        if (::dbName.isInitialized) context.deleteDatabase(dbName)
    }

    private fun openDatabase(): AppDatabase = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
        .allowMainThreadQueries()
        .build()

    private fun job(
        id: String = "job-a2l",
        status: String = "Requested",
        mirrored: Boolean = false,
        title: String = "Repair a leaking tap"
    ) = JobPostEntity(
        id = id,
        title = title,
        category = "Plumbing",
        description = "Kitchen tap is leaking",
        postedByUid = "owner-uid",
        postedByResident = "Customer",
        district = "Kira",
        budgetMinor = 25_000L,
        urgency = "NORMAL",
        status = status,
        assignedProviderId = null,
        assignedProviderName = null,
        createdTimestamp = 1_700_000_000_000L,
        estimatedHours = 1.0,
        materialsCostMinor = 0L,
        safetyFeeMinor = 0L,
        firestoreMirrored = mirrored
    )

    private suspend fun insertPhoto(
        id: String,
        ordinal: Int,
        maxRetries: Int = 3
    ): JobPhotoUploadEntity {
        val photo = JobPhotoUploadEntity(
            id = id,
            jobId = "job-a2l",
            ordinal = ordinal,
            sourceUri = "content://photos/$id",
            objectName = "stable_$id",
            createdAt = ordinal.toLong() + 1L
        )
        db.jobPhotoUploadDao().insertUpload(photo)
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = JobPhotoUploadRetryQueue.actionId(id),
                actionType = JobPhotoUploadRetryQueue.ACTION_TYPE,
                payloadJson = id,
                createdAt = ordinal.toLong() + 1L,
                maxRetries = maxRetries
            )
        )
        return photo
    }

    @Test
    fun `discarded picker grant is released only when no saved upload still references it`() = runBlocking {
        val uri = Uri.parse("content://photos/discarded")
        val released = mutableListOf<Uri>()
        val queue = JobPhotoUploadRetryQueue(
            db = db,
            upload = { _, _ -> error("no photo upload should be drained") },
            releaseSourcePermission = { candidate ->
                released += candidate
                true
            }
        )

        assertTrue(queue.releaseSelectionPermissionIfUnreferenced(uri))
        db.jobPostDao().insertJob(job())
        db.jobPhotoUploadDao().insertUpload(
            JobPhotoUploadEntity(
                id = "photo-still-pending",
                jobId = "job-a2l",
                ordinal = 0,
                sourceUri = uri.toString(),
                objectName = "stable_photo-still-pending"
            )
        )

        assertFalse(queue.releaseSelectionPermissionIfUnreferenced(uri))
        assertEquals(listOf(uri), released)
    }

    @Test
    fun `restart cleanup releases orphaned grants but keeps grants owned by saved uploads`() = runBlocking {
        val orphaned = Uri.parse("content://photos/abandoned-form")
        val retained = Uri.parse("content://photos/durable-upload")
        val released = mutableListOf<Uri>()
        db.jobPostDao().insertJob(job())
        db.jobPhotoUploadDao().insertUpload(
            JobPhotoUploadEntity(
                id = "photo-durable",
                jobId = "job-a2l",
                ordinal = 0,
                sourceUri = retained.toString(),
                objectName = "stable_photo-durable"
            )
        )
        db.close()
        db = openDatabase()

        val queue = JobPhotoUploadRetryQueue(
            db = db,
            upload = { _, _ -> error("startup grant reconciliation must not upload photos") },
            releaseSourcePermission = { uri ->
                released += uri
                true
            }
        )
        val settled = queue.releaseSelectionPermissionsIfUnreferenced(
            listOf(orphaned, retained, orphaned)
        )

        assertEquals(1, settled)
        assertEquals(listOf(orphaned), released)
        assertEquals(1, db.jobPhotoUploadDao().countUploadsUsingSourceUri(retained.toString()))
    }

    @Test
    fun `restart adopts an unqueued local job and photo exactly once`() = runBlocking {
        db.jobPostDao().insertJob(job()) // models a process stop before a legacy retry row exists
        insertPhoto("photo-restart", ordinal = 0)
        db.pendingActionDao().deleteAction(JobPhotoUploadRetryQueue.actionId("photo-restart"))

        db.close()
        db = openDatabase()

        val mirrors = JobMirrorRetryQueue(db)
        val uploads = JobPhotoUploadRetryQueue(db, upload = { _, _ ->
            JobPhotoUploadRetryQueue.UploadResult.Failed()
        })
        assertEquals(1, mirrors.adoptUnmirrored("owner-uid"))
        assertEquals(0, mirrors.adoptUnmirrored("owner-uid"))
        assertEquals(1, uploads.adoptIncomplete("owner-uid"))
        assertEquals(0, uploads.adoptIncomplete("owner-uid"))

        val queued = db.pendingActionDao().getPendingActionsList()
        assertEquals(2, queued.size)
        assertEquals(1, queued.count { it.id == JobMirrorRetryQueue.actionId("job-a2l") })
        assertEquals(1, queued.count { it.id == JobPhotoUploadRetryQueue.actionId("photo-restart") })
        assertFalse(db.jobPostDao().getJobById("job-a2l")!!.firestoreMirrored)
    }

    @Test
    fun `repeated enqueue does not duplicate a stable job mirror action`() = runBlocking {
        db.jobPostDao().insertJob(job())
        val queue = JobMirrorRetryQueue(db)

        assertTrue(queue.enqueue("job-a2l"))
        assertFalse(queue.enqueue("job-a2l"))
        assertEquals(1, db.pendingActionDao().getActionsByType(JobMirrorRetryQueue.ACTION_TYPE).size)
        assertEquals(JobMirrorRetryQueue.actionId("job-a2l"), db.pendingActionDao().getActionsByType(JobMirrorRetryQueue.ACTION_TYPE).single().id)
    }

    @Test
    fun `failed initial mirror remains local and explicit retry resolves after server acknowledgement`() = runBlocking {
        db.jobPostDao().insertJob(job())
        val queue = JobMirrorRetryQueue(db)
        queue.enqueue("job-a2l")

        repeat(3) { queue.drain { false } }
        val failed = db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId("job-a2l"))
        assertEquals("FAILED", failed?.status)
        assertEquals(JobMirrorRetryQueue.FAILURE_SYNC_NOT_CONFIRMED, failed?.failureReason)
        assertFalse(db.jobPostDao().getJobById("job-a2l")!!.firestoreMirrored)
        assertEquals("Repair a leaking tap", db.jobPostDao().getJobById("job-a2l")!!.title)

        assertTrue(queue.retryFailed("job-a2l"))
        val report = queue.drain { true }
        assertEquals(1, report.succeeded)
        assertNull(db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId("job-a2l")))
        assertTrue(db.jobPostDao().getJobById("job-a2l")!!.firestoreMirrored)
    }

    @Test
    fun `local edit made while mirror is in flight is kept and retried from latest snapshot`() = runBlocking {
        db.jobPostDao().insertJob(job())
        val queue = JobMirrorRetryQueue(db)
        queue.enqueue("job-a2l")
        var sentTitles = emptyList<String>()

        val first = queue.drain { snapshot ->
            sentTitles = sentTitles + snapshot.title
            db.jobPostDao().upsertJobUnchecked(snapshot.copy(title = "Customer's newer details"))
            true
        }
        assertEquals(1, first.retryScheduled)
        assertEquals(listOf("Repair a leaking tap"), sentTitles)
        assertEquals("Customer's newer details", db.jobPostDao().getJobById("job-a2l")!!.title)
        assertFalse(db.jobPostDao().getJobById("job-a2l")!!.firestoreMirrored)
        assertEquals(
            JobMirrorRetryQueue.FAILURE_LOCAL_EDIT_DURING_RETRY,
            db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId("job-a2l"))?.failureReason
        )

        queue.drain { snapshot ->
            sentTitles = sentTitles + snapshot.title
            true
        }
        assertEquals(listOf("Repair a leaking tap", "Customer's newer details"), sentTitles)
        assertTrue(db.jobPostDao().getJobById("job-a2l")!!.firestoreMirrored)
    }

    @Test
    fun `partial photo failure retries the same immutable object and preserves uploaded photo`() = runBlocking {
        db.jobPostDao().insertJob(job(mirrored = true))
        val first = insertPhoto("photo-one", ordinal = 0, maxRetries = 1)
        val second = insertPhoto("photo-two", ordinal = 1, maxRetries = 1)
        val objectNames = mutableMapOf<String, MutableList<String>>()
        val releasedPermissions = mutableListOf<String>()
        val attempts = mutableMapOf<String, Int>()

        val uploads = JobPhotoUploadRetryQueue(
            db = db,
            upload = { _, photo ->
                objectNames.getOrPut(photo.id) { mutableListOf() }.add(photo.objectName)
                val attempt = (attempts[photo.id] ?: 0) + 1
                attempts[photo.id] = attempt
                when {
                    photo.id == first.id && attempt == 1 -> JobPhotoUploadRetryQueue.UploadResult.Failed(
                        JobPhotoUploadRetryQueue.FAILURE_UPLOAD_NOT_CONFIRMED
                    )
                    else -> JobPhotoUploadRetryQueue.UploadResult.Uploaded(
                        downloadUrl = "https://storage.example/${photo.id}",
                        objectPath = "jobs/job-a2l/initial/${photo.objectName}"
                    )
                }
            },
            releaseSourcePermission = {
                releasedPermissions += it.toString()
                true
            }
        )

        val partial = uploads.drain()
        assertEquals(1, partial.abandoned)
        assertEquals(1, partial.succeeded)
        assertEquals("FAILED", db.pendingActionDao().getActionById(JobPhotoUploadRetryQueue.actionId(first.id))?.status)
        assertEquals("UPLOADED", db.jobPhotoUploadDao().getUploadById(second.id)?.status)
        assertEquals("", db.jobPhotoUploadDao().getUploadById(second.id)?.sourceUri)
        assertEquals(listOf("https://storage.example/${second.id}"), db.jobPostDao().getJobById("job-a2l")!!.photos)
        assertFalse(db.jobPostDao().getJobById("job-a2l")!!.firestoreMirrored)

        assertTrue(uploads.retryFailed(first.id))
        // The first upload made the parent job dirty. A mirror acknowledgement is required before
        // another Storage write can be attempted.
        val mirror = JobMirrorRetryQueue(db)
        assertEquals(1, mirror.drain { true }.succeeded)
        assertEquals(1, uploads.drain().succeeded)

        assertEquals(listOf("stable_${first.id}", "stable_${first.id}"), objectNames[first.id])
        assertEquals(listOf("stable_${second.id}"), objectNames[second.id])
        val complete = db.jobPostDao().getJobById("job-a2l")!!
        assertEquals(2, complete.photos.size)
        assertEquals(2, db.jobPhotoUploadDao().getUploadsForJob("job-a2l").count { it.status == "UPLOADED" })
        assertTrue(releasedPermissions.contains(Uri.parse(first.sourceUri).toString()))
        assertTrue(releasedPermissions.contains(Uri.parse(second.sourceUri).toString()))
        assertNull(db.pendingActionDao().getActionById(JobPhotoUploadRetryQueue.actionId(first.id)))
    }

    @Test
    fun `restart releases picker grant after upload receipt without reuploading`() = runBlocking {
        db.jobPostDao().insertJob(job(mirrored = true))
        val photo = insertPhoto("photo-grant", ordinal = 0)
        var firstReleaseAttempts = 0
        val firstProcessQueue = JobPhotoUploadRetryQueue(
            db = db,
            upload = { _, row -> JobPhotoUploadRetryQueue.UploadResult.Uploaded(
                "https://storage.example/${row.id}",
                "jobs/job-a2l/initial/${row.objectName}"
            ) },
            releaseSourcePermission = {
                firstReleaseAttempts++
                false // simulate process-side permission cleanup not completing
            }
        )
        assertEquals(1, firstProcessQueue.drain().succeeded)
        assertEquals(1, firstReleaseAttempts)
        assertEquals("UPLOADED", db.jobPhotoUploadDao().getUploadById(photo.id)?.status)
        assertEquals(photo.sourceUri, db.jobPhotoUploadDao().getUploadById(photo.id)?.sourceUri)
        assertEquals(1, db.jobPhotoUploadDao().countUploadedAwaitingGrantRelease())

        db.close()
        db = openDatabase()
        var uploadCallsAfterRestart = 0
        var releasedAfterRestart: Uri? = null
        val restartedQueue = JobPhotoUploadRetryQueue(
            db = db,
            upload = { _, _ ->
                uploadCallsAfterRestart++
                error("an acknowledged photo must not upload again")
            },
            releaseSourcePermission = {
                releasedAfterRestart = it
                true
            }
        )
        restartedQueue.drain()

        assertEquals(0, uploadCallsAfterRestart)
        assertEquals(Uri.parse(photo.sourceUri), releasedAfterRestart)
        assertEquals("", db.jobPhotoUploadDao().getUploadById(photo.id)?.sourceUri)
        assertEquals(0, db.jobPhotoUploadDao().countUploadedAwaitingGrantRelease())
        assertEquals("UPLOADED", db.jobPhotoUploadDao().getUploadById(photo.id)?.status)
    }

    @Test
    fun `stale mirror and photo failures are cleared only after durable success markers`() = runBlocking {
        db.jobPostDao().insertJob(job(mirrored = true))
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = JobMirrorRetryQueue.actionId("job-a2l"),
                actionType = JobMirrorRetryQueue.ACTION_TYPE,
                payloadJson = "job-a2l",
                status = "FAILED",
                failureReason = JobMirrorRetryQueue.FAILURE_SYNC_NOT_CONFIRMED
            )
        )
        val uploaded = JobPhotoUploadEntity(
            id = "photo-already-uploaded",
            jobId = "job-a2l",
            ordinal = 0,
            sourceUri = "",
            objectName = "stable_uploaded",
            status = "UPLOADED",
            downloadUrl = "https://storage.example/uploaded",
            objectPath = "jobs/job-a2l/initial/stable_uploaded"
        )
        db.jobPhotoUploadDao().insertUpload(uploaded)
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = JobPhotoUploadRetryQueue.actionId(uploaded.id),
                actionType = JobPhotoUploadRetryQueue.ACTION_TYPE,
                payloadJson = uploaded.id,
                status = "FAILED"
            )
        )

        JobMirrorRetryQueue(db).drain { error("a confirmed mirror must not be replayed") }
        JobPhotoUploadRetryQueue(db, upload = { _, _ -> error("an uploaded photo must not be uploaded again") }).drain()

        assertNull(db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId("job-a2l")))
        assertNull(db.pendingActionDao().getActionById(JobPhotoUploadRetryQueue.actionId(uploaded.id)))
        assertEquals("UPLOADED", db.jobPhotoUploadDao().getUploadById(uploaded.id)?.status)
    }

    @Test
    fun `status transition enqueue is idempotent and rejects a competing edge`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { _, _, _ -> true },
            applyRemote = { _, _, _, _ -> JobStatusWriteResult.RetryableFailure }
        )

        val first = queue.enqueue(stored, stored.status, JobStatus.QUOTING, "owner-uid", "")
        val repeated = queue.enqueue(stored, stored.status, JobStatus.QUOTING, "owner-uid", "")
        val competing = queue.enqueue(stored, stored.status, JobStatus.QUOTING, "different-actor", "")
        assertEquals(JobStatusRetryQueue.actionId(stored.id), first)
        assertEquals(first, repeated)
        assertNull(competing)
        assertEquals(1, db.pendingActionDao().getActionsByType(JobStatusRetryQueue.ACTION_TYPE).size)
    }

    @Test
    fun `status retry adopts a legacy random-key action without losing its transition`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        val transitionId = "legacy-transition"
        val legacyActionId = "sync_job_status_$transitionId"
        val payload = JSONObject()
            .put("transitionId", transitionId)
            .put("jobId", stored.id)
            .put("expectedStoredStatus", stored.status)
            .put("targetStatus", JobStatus.QUOTING.value)
            .put("actorUid", "owner-uid")
            .put("reason", "")
            .toString()
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = legacyActionId,
                actionType = JobStatusRetryQueue.ACTION_TYPE,
                payloadJson = payload
            )
        )
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { actor, row, _ -> actor == row.postedByUid },
            applyRemote = { _, _, _, _ -> JobStatusWriteResult.Applied }
        )

        assertEquals(legacyActionId, queue.enqueue(stored, stored.status, JobStatus.QUOTING, "owner-uid", ""))
        assertEquals(1, queue.drain().succeeded)
        assertEquals("QUOTING", db.jobPostDao().getJobById(stored.id)?.status)
        assertNull(db.pendingActionDao().getActionById(legacyActionId))
    }

    @Test
    fun `status enqueue rereads the stored job inside its transaction`() = runBlocking {
        val stale = job(mirrored = true)
        db.jobPostDao().insertJob(stale)
        db.jobPostDao().upsertJobUnchecked(stale.copy(status = "WORKER_SELECTED"))
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { _, _, _ -> true },
            applyRemote = { _, _, _, _ -> error("stale status intent must not be sent") }
        )

        assertNull(queue.enqueue(stale, stale.status, JobStatus.QUOTING, "owner-uid", ""))
        assertTrue(db.pendingActionDao().getActionsByType(JobStatusRetryQueue.ACTION_TYPE).isEmpty())
    }

    @Test
    fun `status intent waits behind a new full job mirror without spending retry budget`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        var remoteCalls = 0
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { actor, row, _ -> actor == row.postedByUid },
            applyRemote = { _, _, _, _ ->
                remoteCalls++
                JobStatusWriteResult.Applied
            }
        )
        val actionId = queue.enqueue(stored, stored.status, JobStatus.QUOTING, "owner-uid", "").orEmpty()
        db.jobPostDao().upsertJobUnchecked(stored.copy(title = "Edited offline", firestoreMirrored = false))
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = JobMirrorRetryQueue.actionId(stored.id),
                actionType = JobMirrorRetryQueue.ACTION_TYPE,
                payloadJson = stored.id
            )
        )

        val waiting = queue.drain()
        assertEquals(0, waiting.attempted)
        assertEquals(0, waiting.retryScheduled)
        assertEquals(0, remoteCalls)
        assertEquals(0, db.pendingActionDao().getActionById(actionId)?.retryCount)

        db.pendingActionDao().deleteAction(JobMirrorRetryQueue.actionId(stored.id))
        db.jobPostDao().upsertJobUnchecked(stored.copy(title = "Edited offline", firestoreMirrored = true))
        assertEquals(1, queue.drain().succeeded)
        assertEquals(1, remoteCalls)
    }

    @Test
    fun `status intent retries server compare and set before local status and audit commit`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        var remote: JobStatusWriteResult = JobStatusWriteResult.RetryableFailure
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { actor, row, _ -> actor == row.postedByUid },
            applyRemote = { _, _, _, _ -> remote }
        )

        val actionId = queue.enqueue(
            job = stored,
            expectedStoredStatus = stored.status,
            targetStatus = JobStatus.QUOTING,
            actorUid = "owner-uid",
            reason = "Customer confirmed a quote"
        )!!
        repeat(3) { queue.drain() }
        val failed = db.pendingActionDao().getActionById(actionId)
        assertEquals("FAILED", failed?.status)
        assertEquals(JobStatusRetryQueue.FAILURE_SYNC_NOT_CONFIRMED, failed?.failureReason)
        assertEquals("Requested", db.jobPostDao().getJobById(stored.id)?.status)
        assertTrue(db.jobStatusAuditDao().getAuditTrailForJob(stored.id).isEmpty())

        assertTrue(queue.retryFailed(actionId))
        remote = JobStatusWriteResult.Applied
        assertEquals(1, queue.drain().succeeded)
        assertNull(db.pendingActionDao().getActionById(actionId))
        assertEquals("QUOTING", db.jobPostDao().getJobById(stored.id)?.status)
        val audit = db.jobStatusAuditDao().getAuditTrailForJob(stored.id).single()
        assertEquals("Requested", audit.fromStatus)
        assertEquals("QUOTING", audit.toStatus)
        assertEquals("owner-uid", audit.changedBy)
        assertEquals("Customer confirmed a quote", audit.reason)
    }

    @Test
    fun `idempotent remote acknowledgement writes one stable audit when local target already arrived`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { actor, row, _ -> actor == row.postedByUid },
            applyRemote = { _, _, _, _ -> JobStatusWriteResult.AlreadyApplied }
        )
        val actionId = queue.enqueue(stored, stored.status, JobStatus.QUOTING, "owner-uid", "").orEmpty()
        assertEquals(JobStatusRetryQueue.actionId(stored.id), actionId)
        val transitionId = JSONObject(db.pendingActionDao().getActionById(actionId)!!.payloadJson)
            .getString("transitionId")
        // A server listener or parallel local writer already projected the requested target.
        db.jobPostDao().upsertJobUnchecked(stored.copy(status = JobStatus.QUOTING.value))

        assertEquals(1, queue.drain().succeeded)
        val audit = db.jobStatusAuditDao().getAuditTrailForJob(stored.id).single()
        assertEquals(1, db.jobStatusAuditDao().getAuditTrailForJob(stored.id).size)
        assertEquals("status_$transitionId", audit.id)
        assertNull(db.pendingActionDao().getActionById(actionId))
    }

    @Test
    fun `remote conflict and local out of order status updates never overwrite the current state`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        var remoteCalls = 0
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { _, _, _ -> true },
            applyRemote = { _, _, _, _ ->
                remoteCalls++
                JobStatusWriteResult.Conflict
            }
        )
        val actionId = queue.enqueue(stored, stored.status, JobStatus.QUOTING, "owner-uid", "").orEmpty()
        assertTrue(actionId.isNotBlank())
        queue.drain()
        assertEquals("FAILED", db.pendingActionDao().getActionById(actionId)?.status)
        assertEquals(JobStatusRetryQueue.FAILURE_CONFLICT, db.pendingActionDao().getActionById(actionId)?.failureReason)
        assertEquals("Requested", db.jobPostDao().getJobById(stored.id)?.status)

        // Once local state advances independently, the original request is immediately failed without
        // sending a second, stale compare-and-set to the server.
        assertTrue(queue.retryFailed(actionId))
        db.jobPostDao().upsertJobUnchecked(stored.copy(status = "WORKER_SELECTED"))
        queue.drain()
        assertEquals(1, remoteCalls)
        assertEquals("WORKER_SELECTED", db.jobPostDao().getJobById(stored.id)?.status)
        assertEquals(JobStatusRetryQueue.FAILURE_LOCAL_CONFLICT, db.pendingActionDao().getActionById(actionId)?.failureReason)
        assertTrue(queue.discardFailed(actionId))
        assertNull(db.pendingActionDao().getActionById(actionId))
        assertEquals("WORKER_SELECTED", db.jobPostDao().getJobById(stored.id)?.status)
    }

    @Test
    fun `status outbox refuses cancellation and source keeps server first cancellation ordering`() = runBlocking {
        val stored = job(mirrored = true)
        db.jobPostDao().insertJob(stored)
        val queue = JobStatusRetryQueue(
            db = db,
            authorize = { _, _, _ -> true },
            applyRemote = { _, _, _, _ -> JobStatusWriteResult.Applied }
        )
        assertNull(queue.enqueue(stored, stored.status, JobStatus.CANCELLED, "owner-uid", "resident request"))
        assertTrue(db.pendingActionDao().getActionsByType(JobStatusRetryQueue.ACTION_TYPE).isEmpty())

        val repositorySource = listOf(
            File("src/main/java/com/example/data/repository/SkillsExchangeRepository.kt"),
            File("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt"),
            File("../app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt")
        ).firstOrNull { it.exists() }?.readText() ?: error("SkillsExchangeRepository source not found")
        val cancelBody = repositorySource
            .substringAfter("suspend fun cancelJob(jobId: String, reason: String = \"\"): Boolean {")
            .substringBefore("\n    var lastCancellationMessage")
        assertTrue(cancelBody.contains("firebaseService.cancelJob(jobId, reason)"))
        assertTrue(cancelBody.indexOf("firebaseService.cancelJob(jobId, reason)") < cancelBody.indexOf("db.jobPostDao().updateJobStatus"))
        assertFalse(cancelBody.contains("jobStatusRetries"))

        val discardBody = repositorySource
            .substringAfter("suspend fun discardFailedAction(actionId: String): Boolean =")
            .substringBefore("\n    suspend fun markActionCompleted")
        assertTrue(discardBody.contains("jobStatusRetries.discardFailed(actionId)"))
        assertFalse(discardBody.contains("pendingActionDao().discardFailedAction"))
        val clearBody = repositorySource
            .substringAfter("suspend fun clearAllUserData() {")
            .substringBefore("db.sosIncidentDao().clearAllSosIncidents()")
        val releaseIndex = clearBody.indexOf("releaseAcknowledgedSourcePermissions()")
        val guardIndex = clearBody.indexOf("check(!hasUnresolvedJobWork())")
        assertTrue(releaseIndex >= 0 && guardIndex > releaseIndex)
        assertTrue(clearBody.contains("db.jobPhotoUploadDao().clearAll()"))
        val unresolvedBody = repositorySource
            .substringAfter("suspend fun hasUnresolvedJobWork(): Boolean {")
            .substringBefore("\n    }\n\n    /** Local evidence")
        assertTrue(unresolvedBody.contains("countUploadedAwaitingGrantRelease()"))
        assertTrue(unresolvedBody.contains("releaseAcknowledgedSourcePermissions()"))
    }
}
