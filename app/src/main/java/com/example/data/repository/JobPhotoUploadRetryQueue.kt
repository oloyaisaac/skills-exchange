package com.example.data.repository

import android.net.Uri
import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.JobPhotoUploadEntity
import com.example.data.db.JobPostEntity
import com.example.data.db.PendingActionEntity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Durable retry state for the photos selected while creating a job. */
class JobPhotoUploadRetryQueue(
    private val db: AppDatabase,
    private val upload: suspend (JobPostEntity, JobPhotoUploadEntity) -> UploadResult,
    /** Returns true only when the grant was released or no persistable grant existed. */
    private val releaseSourcePermission: (Uri) -> Boolean = { true }
) {
    companion object {
        const val ACTION_TYPE = "UPLOAD_JOB_PHOTO"
        const val FAILURE_SOURCE_UNAVAILABLE = "PHOTO_SOURCE_UNAVAILABLE"
        const val FAILURE_UPLOAD_NOT_CONFIRMED = "PHOTO_UPLOAD_NOT_CONFIRMED"
        const val FAILURE_OBJECT_CONFLICT = "PHOTO_OBJECT_CONFLICT"
        const val FAILURE_JOB_NOT_MIRRORED = "JOB_NOT_MIRRORED"
        const val FAILURE_MISSING_LOCAL_JOB = "MISSING_LOCAL_JOB"
        const val FAILURE_MISSING_PHOTO = "MISSING_LOCAL_PHOTO"

        fun actionId(photoId: String): String = "upload_job_photo_$photoId"
    }

    sealed class UploadResult {
        data class Uploaded(val downloadUrl: String, val objectPath: String) : UploadResult()
        data class Failed(val reason: String = FAILURE_UPLOAD_NOT_CONFIRMED) : UploadResult()
    }

    private val drainMutex = Mutex()

    /**
     * Release a grant when a user removes or discards an unsubmitted picker selection. Keep it if
     * any durable upload row still references the URI; its retry queue owns that grant until upload
     * acknowledgement and the normal post-upload cleanup succeeds.
     */
    suspend fun releaseSelectionPermissionIfUnreferenced(uri: Uri): Boolean = db.withTransaction {
        if (db.jobPhotoUploadDao().countUploadsUsingSourceUri(uri.toString()) > 0) {
            return@withTransaction false
        }
        try {
            releaseSourcePermission(uri)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Reconcile picker grants after process restart. A grant can outlive a form that was lost before
     * its job/photo rows were committed; release that orphan, but leave every URI owned by an upload.
     */
    suspend fun releaseSelectionPermissionsIfUnreferenced(uris: Iterable<Uri>): Int {
        var settled = 0
        for (uri in uris.distinct()) {
            if (releaseSelectionPermissionIfUnreferenced(uri)) settled++
        }
        return settled
    }

    /** Called during reconciliation to recover a photo row even if queue creation was interrupted. */
    suspend fun adoptIncomplete(uid: String): Int {
        if (uid.isBlank()) return 0
        var adopted = 0
        for (photo in db.jobPhotoUploadDao().getIncompleteUploads(uid)) {
            val inserted = db.withTransaction {
                val id = actionId(photo.id)
                val prior = db.pendingActionDao().getActionById(id)
                if (prior != null) {
                    check(prior.actionType == ACTION_TYPE && prior.payloadJson == photo.id) {
                        "Photo retry binding conflict"
                    }
                    false // A FAILED row stays failed until the user explicitly retries it.
                } else {
                    db.pendingActionDao().insertAction(
                        PendingActionEntity(id = id, actionType = ACTION_TYPE, payloadJson = photo.id)
                    )
                    true
                }
            }
            if (inserted) adopted++
        }
        return adopted
    }

    /** Explicit retry reuses the same photo row and stable Storage object name. */
    suspend fun retryFailed(photoId: String): Boolean = db.withTransaction {
        val id = actionId(photoId)
        val action = db.pendingActionDao().getActionById(id) ?: return@withTransaction false
        check(action.actionType == ACTION_TYPE && action.payloadJson == photoId) {
            "Photo retry binding conflict"
        }
        val photo = db.jobPhotoUploadDao().getUploadById(photoId) ?: return@withTransaction false
        if (action.status != "FAILED") return@withTransaction false
        if (photo.status == "UPLOADED") {
            db.pendingActionDao().deleteAction(id)
            return@withTransaction true
        }
        db.jobPhotoUploadDao().updateUpload(photo.copy(status = "PENDING", failureReason = null))
        db.pendingActionDao().updateActionStatus(id, "PENDING", 0, null)
        true
    }

    data class Report(
        val attempted: Int = 0,
        val succeeded: Int = 0,
        val retryScheduled: Int = 0,
        val abandoned: Int = 0,
        val waitingForJobMirror: Int = 0
    )

    private enum class Outcome { SUCCESS, RETRY, ABANDONED, WAITING, NO_LONGER_CURRENT }

    /** Uploads at most one time per action in a pass; immutable Storage objects make retry safe. */
    suspend fun drain(): Report = drainMutex.withLock {
        var attempted = 0
        var succeeded = 0
        var retryScheduled = 0
        var abandoned = 0
        var waitingForJobMirror = 0

        // Finish a grant release interrupted after a previous durable upload acknowledgement before
        // considering any retry work. These URIs remain device-local and are never sent remotely.
        releaseAcknowledgedSourcePermissions()

        // The upload row is marked UPLOADED in the same Room transaction that stores its URL and
        // removes the normal action. Resolve any stale FAILED action only from that durable success
        // marker; never clear an incomplete photo or a source URI before its grant is released.
        for (action in db.pendingActionDao().getActionsByType(ACTION_TYPE).filter { it.status == "FAILED" }) {
            db.withTransaction {
                val currentAction = db.pendingActionDao().getActionById(action.id)
                val photo = db.jobPhotoUploadDao().getUploadById(action.payloadJson)
                if (currentAction != null && currentAction == action &&
                    action.id == actionId(action.payloadJson) &&
                    currentAction.actionType == ACTION_TYPE && currentAction.payloadJson == action.payloadJson &&
                    photo?.status == "UPLOADED"
                ) {
                    db.pendingActionDao().deleteAction(action.id)
                }
            }
        }

        val actions = db.pendingActionDao().getPendingActionsList()
            .filter { it.actionType == ACTION_TYPE }
        for (action in actions) {
            val photo = db.jobPhotoUploadDao().getUploadById(action.payloadJson)
            val job = photo?.let { db.jobPostDao().getJobById(it.jobId) }
            if (photo == null || job == null) {
                attempted++
                val outcome = failAction(action, if (photo == null) FAILURE_MISSING_PHOTO else FAILURE_MISSING_LOCAL_JOB)
                if (outcome == Outcome.ABANDONED) abandoned++ else retryScheduled++
                continue
            }
            if (!job.firestoreMirrored) {
                waitingForJobMirror++
                continue
            }

            attempted++
            val result = try {
                upload(job, photo)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                UploadResult.Failed()
            }

            val outcome = when (result) {
                is UploadResult.Uploaded -> completeUpload(action, photo, job, result)
                is UploadResult.Failed -> failAction(action, result.reason)
            }
            when (outcome) {
                Outcome.SUCCESS -> succeeded++
                Outcome.RETRY -> retryScheduled++
                Outcome.ABANDONED -> abandoned++
                Outcome.WAITING, Outcome.NO_LONGER_CURRENT -> Unit
            }
        }
        // If the process stops after Room records the uploaded URL, the retained URI lets the next
        // drain release the picker grant without uploading the immutable Storage object again.
        releaseAcknowledgedSourcePermissions()
        Report(attempted, succeeded, retryScheduled, abandoned, waitingForJobMirror)
    }

    /** Release only grants for uploads already durably confirmed and recorded in Room. */
    suspend fun releaseAcknowledgedSourcePermissions(): Boolean {
        for (photo in db.jobPhotoUploadDao().getUploadedAwaitingGrantRelease()) {
            val uri = runCatching { Uri.parse(photo.sourceUri) }.getOrNull()
            val released = if (uri == null || uri.scheme != "content") {
                true // Non-content references do not carry Photo Picker persistable grants.
            } else {
                try {
                    releaseSourcePermission(uri)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    false
                }
            }
            if (released) {
                db.withTransaction {
                    val current = db.jobPhotoUploadDao().getUploadById(photo.id)
                    if (current?.status == "UPLOADED" && current.sourceUri == photo.sourceUri) {
                        db.jobPhotoUploadDao().updateUpload(current.copy(sourceUri = ""))
                    }
                }
            }
        }
        return db.jobPhotoUploadDao().countUploadedAwaitingGrantRelease() == 0
    }

    private suspend fun completeUpload(
        action: PendingActionEntity,
        photo: JobPhotoUploadEntity,
        initialJob: JobPostEntity,
        uploaded: UploadResult.Uploaded
    ): Outcome = db.withTransaction {
        if (db.pendingActionDao().getActionById(action.id) != action) {
            return@withTransaction Outcome.NO_LONGER_CURRENT
        }
        val currentPhoto = db.jobPhotoUploadDao().getUploadById(photo.id)
            ?: return@withTransaction failInsideTransaction(action, FAILURE_MISSING_PHOTO)
        val currentJob = db.jobPostDao().getJobById(initialJob.id)
            ?: return@withTransaction failInsideTransaction(action, FAILURE_MISSING_LOCAL_JOB)
        if (!currentJob.firestoreMirrored) return@withTransaction Outcome.WAITING
        if (currentPhoto.status == "UPLOADED") {
            db.pendingActionDao().deleteAction(action.id)
            return@withTransaction Outcome.SUCCESS
        }
        val urls = (currentJob.photos + uploaded.downloadUrl).distinct()
        db.jobPostDao().upsertJobUnchecked(currentJob.copy(photos = urls, firestoreMirrored = false))
        db.jobPhotoUploadDao().updateUpload(
            currentPhoto.copy(
                status = "UPLOADED",
                downloadUrl = uploaded.downloadUrl,
                objectPath = uploaded.objectPath,
                failureReason = null
            )
        )
        db.pendingActionDao().deleteAction(action.id)
        ensureJobMirrorAction(currentJob.id)
        Outcome.SUCCESS
    }

    private suspend fun failAction(action: PendingActionEntity, reason: String): Outcome = db.withTransaction {
        if (db.pendingActionDao().getActionById(action.id) != action) {
            return@withTransaction Outcome.NO_LONGER_CURRENT
        }
        val photo = db.jobPhotoUploadDao().getUploadById(action.payloadJson)
        if (photo != null && photo.status != "UPLOADED") {
            db.jobPhotoUploadDao().updateUpload(photo.copy(status = "FAILED", failureReason = reason))
        }
        failInsideTransaction(action, reason)
    }

    private suspend fun failInsideTransaction(action: PendingActionEntity, reason: String): Outcome {
        val next = action.retryCount + 1
        val failed = next >= action.maxRetries
        db.pendingActionDao().updateActionStatus(
            action.id,
            if (failed) "FAILED" else "PENDING",
            next,
            reason
        )
        return if (failed) Outcome.ABANDONED else Outcome.RETRY
    }

    private suspend fun ensureJobMirrorAction(jobId: String) {
        val id = JobMirrorRetryQueue.actionId(jobId)
        val existing = db.pendingActionDao().getActionById(id)
        if (existing == null) {
            db.pendingActionDao().insertAction(
                PendingActionEntity(
                    id = id,
                    actionType = JobMirrorRetryQueue.ACTION_TYPE,
                    payloadJson = jobId
                )
            )
        } else {
            check(existing.actionType == JobMirrorRetryQueue.ACTION_TYPE && existing.payloadJson == jobId) {
                "Job retry binding conflict"
            }
            // Preserve a FAILED dead letter; the photo remains safely attached locally and the
            // separate mirror failure can be retried explicitly without uploading the photo again.
        }
    }
}
