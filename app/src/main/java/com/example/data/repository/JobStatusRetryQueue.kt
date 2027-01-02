package com.example.data.repository

import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.db.JobStatus
import com.example.data.db.JobStatusAuditEntity
import com.example.data.db.PendingActionEntity
import com.example.data.remote.JobStatusWriteResult
import com.example.util.JobStatusVocabulary
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import java.util.UUID

/** Durable compare-and-set outbox for non-cancellation status transitions. */
class JobStatusRetryQueue(
    private val db: AppDatabase,
    private val authorize: (String, JobPostEntity, JobStatus) -> Boolean,
    private val applyRemote: suspend (JobPostEntity, String, String, String) -> JobStatusWriteResult
) {
    companion object {
        const val ACTION_TYPE = "SYNC_JOB_STATUS"
        const val FAILURE_SYNC_NOT_CONFIRMED = "STATUS_SYNC_NOT_CONFIRMED"
        const val FAILURE_CONFLICT = "STATUS_CONFLICT"
        const val FAILURE_LOCAL_CONFLICT = "STATUS_LOCAL_CONFLICT"
        const val FAILURE_UNAUTHORIZED = "STATUS_UNAUTHORIZED"
        const val FAILURE_MISSING_JOB = "MISSING_LOCAL_JOB"
        const val FAILURE_INVALID_ACTION = "INVALID_STATUS_ACTION"

        private const val ACTION_PREFIX = "sync_job_status_"

        fun actionId(jobId: String): String = "$ACTION_PREFIX$jobId"
    }

    data class Payload(
        val transitionId: String,
        val jobId: String,
        val expectedStoredStatus: String,
        val targetStatus: String,
        val actorUid: String,
        val reason: String
    )

    data class Report(
        val attempted: Int = 0,
        val succeeded: Int = 0,
        val retryScheduled: Int = 0,
        val abandoned: Int = 0
    )

    private enum class Outcome { SUCCESS, RETRY, ABANDONED, NO_LONGER_CURRENT }
    private val drainMutex = Mutex()

    /** Store intent before transport. At most one unresolved transition is allowed per job. */
    suspend fun enqueue(
        job: JobPostEntity,
        expectedStoredStatus: String,
        targetStatus: JobStatus,
        actorUid: String,
        reason: String
    ): String? = db.withTransaction {
        if (job.id.isBlank() || '/' in job.id || actorUid.isBlank() || targetStatus == JobStatus.CANCELLED) {
            return@withTransaction null
        }
        // Re-read the authoritative local row inside the same transaction that reserves the outbox
        // key. The caller's snapshot can go stale between its authorization check and this insert.
        val currentJob = db.jobPostDao().getJobById(job.id) ?: return@withTransaction null
        val currentState = JobStatusVocabulary.canonical(currentJob.status) ?: return@withTransaction null
        val expectedState = JobStatusVocabulary.canonical(expectedStoredStatus) ?: return@withTransaction null
        if (currentState != expectedState || !currentJob.firestoreMirrored ||
            !JobStatus.canTransition(currentState, targetStatus) ||
            (actorUid != currentJob.postedByUid && actorUid != currentJob.assignedProviderUid) ||
            !authorize(actorUid, currentJob, targetStatus)
        ) return@withTransaction null
        val mirrorAction = db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId(currentJob.id))
        if (mirrorAction != null) return@withTransaction null

        // One deterministic action key per job makes the single-unresolved-edge rule independent
        // of page limits or payload scans. A failed intent must be explicitly retried/discarded
        // before a different status edge for the same job can be created.
        val id = actionId(job.id)
        val prior = db.pendingActionDao().getActionById(id)
        if (prior != null) {
            if (prior.actionType != ACTION_TYPE) return@withTransaction null
            val existing = runCatching { decode(prior.payloadJson) }.getOrNull() ?: return@withTransaction null
            return@withTransaction prior.id.takeIf {
                existing.jobId == job.id &&
                    existing.expectedStoredStatus == expectedStoredStatus &&
                    existing.targetStatus == targetStatus.value && existing.actorUid == actorUid
            }
        }
        // Earlier in-development builds used the random transition token as the action suffix.
        // Adopt a matching durable row rather than stranding an already-queued edge after upgrade.
        val legacy = db.pendingActionDao().getActionsByType(ACTION_TYPE).firstOrNull { candidate ->
            val existing = runCatching { decode(candidate.payloadJson) }.getOrNull()
            existing != null && existing.jobId == currentJob.id &&
                candidate.id == "$ACTION_PREFIX${existing.transitionId}"
        }
        if (legacy != null) {
            val existing = runCatching { decode(legacy.payloadJson) }.getOrNull() ?: return@withTransaction null
            return@withTransaction legacy.id.takeIf {
                existing.expectedStoredStatus == expectedStoredStatus &&
                    existing.targetStatus == targetStatus.value && existing.actorUid == actorUid
            }
        }

        val transitionId = UUID.randomUUID().toString()
        val payload = Payload(
            transitionId = transitionId,
            jobId = job.id,
            expectedStoredStatus = expectedStoredStatus,
            targetStatus = targetStatus.value,
            actorUid = actorUid,
            reason = reason.take(500)
        )
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = id,
                actionType = ACTION_TYPE,
                payloadJson = encode(payload)
            )
        )
        id
    }

    /** One bounded pass; a repeated attempt is safe because the remote write is compare-and-set. */
    suspend fun drain(): Report = drainMutex.withLock {
        var attempted = 0
        var succeeded = 0
        var retryScheduled = 0
        var abandoned = 0
        val actions = db.pendingActionDao().getPendingActionsList()
            .filter { it.actionType == ACTION_TYPE }

        for (action in actions) {
            val payload = runCatching { decode(action.payloadJson) }.getOrNull()
            if (payload == null || !matchesActionId(action.id, payload)) {
                attempted++
                if (fail(action, FAILURE_INVALID_ACTION, immediate = true) == Outcome.ABANDONED) abandoned++
                continue
            }
            val job = db.jobPostDao().getJobById(payload.jobId)
            if (job == null) {
                attempted++
                if (fail(action, FAILURE_MISSING_JOB) == Outcome.ABANDONED) abandoned++ else retryScheduled++
                continue
            }
            // A concurrent photo or job edit may have opened a full-document mirror after this
            // status intent was queued. Wait for that acknowledgement rather than racing a stale
            // document write against the status compare-and-set.
            if (!job.firestoreMirrored ||
                db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId(job.id)) != null
            ) continue
            val localState = JobStatusVocabulary.canonical(job.status)?.value
            val expectedState = JobStatusVocabulary.canonical(payload.expectedStoredStatus)?.value
            val target = JobStatusVocabulary.canonical(payload.targetStatus)
            if (expectedState == null || target == null || target == JobStatus.CANCELLED ||
                !JobStatus.canTransition(JobStatus.fromValue(expectedState) ?: target, target)
            ) {
                attempted++
                if (fail(action, FAILURE_INVALID_ACTION, immediate = true) == Outcome.ABANDONED) abandoned++
                continue
            }
            if (localState != expectedState && localState != target.value) {
                attempted++
                if (fail(action, FAILURE_LOCAL_CONFLICT, immediate = true) == Outcome.ABANDONED) abandoned++
                continue
            }
            val isParticipant = payload.actorUid == job.postedByUid || payload.actorUid == job.assignedProviderUid
            val authorized = isParticipant &&
                (localState == target.value || authorize(payload.actorUid, job, target))
            if (!authorized) {
                attempted++
                if (fail(action, FAILURE_UNAUTHORIZED, immediate = true) == Outcome.ABANDONED) abandoned++
                continue
            }

            attempted++
            val remote = try {
                applyRemote(job, payload.expectedStoredStatus, target.value, payload.actorUid)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                JobStatusWriteResult.RetryableFailure
            }
            val outcome = when (remote) {
                JobStatusWriteResult.Applied, JobStatusWriteResult.AlreadyApplied ->
                    commitLocal(action, payload, target)
                JobStatusWriteResult.Conflict -> fail(action, FAILURE_CONFLICT, immediate = true)
                JobStatusWriteResult.Unauthorized -> fail(action, FAILURE_UNAUTHORIZED, immediate = true)
                JobStatusWriteResult.RetryableFailure -> fail(action, FAILURE_SYNC_NOT_CONFIRMED)
            }
            when (outcome) {
                Outcome.SUCCESS -> succeeded++
                Outcome.RETRY -> retryScheduled++
                Outcome.ABANDONED -> abandoned++
                Outcome.NO_LONGER_CURRENT -> Unit
            }
        }
        Report(attempted, succeeded, retryScheduled, abandoned)
    }

    /** A user retry reuses the same source/target pair, never a newly-read stale transition. */
    suspend fun retryFailed(actionKey: String): Boolean = db.withTransaction {
        val action = db.pendingActionDao().getActionById(actionKey) ?: return@withTransaction false
        if (action.actionType != ACTION_TYPE || action.status != "FAILED") return@withTransaction false
        val payload = runCatching { decode(action.payloadJson) }.getOrNull() ?: return@withTransaction false
        if (!matchesActionId(action.id, payload)) return@withTransaction false
        val job = db.jobPostDao().getJobById(payload.jobId) ?: return@withTransaction false
        val current = JobStatusVocabulary.canonical(job.status)?.value
        val expected = JobStatusVocabulary.canonical(payload.expectedStoredStatus)?.value
        val target = JobStatusVocabulary.canonical(payload.targetStatus)?.value
        if (current != expected && current != target) return@withTransaction false
        db.pendingActionDao().updateActionStatus(action.id, "PENDING", 0, null)
        true
    }

    /** Safe discard removes only a FAILED status intent; the job row itself is never changed. */
    suspend fun discardFailed(actionId: String): Boolean = db.withTransaction {
        val action = db.pendingActionDao().getActionById(actionId) ?: return@withTransaction false
        if (action.actionType != ACTION_TYPE || action.status != "FAILED") return@withTransaction false
        db.pendingActionDao().discardFailedAction(actionId) == 1
    }

    private suspend fun commitLocal(action: PendingActionEntity, payload: Payload, target: JobStatus): Outcome =
        db.withTransaction {
            if (db.pendingActionDao().getActionById(action.id) != action) {
                return@withTransaction Outcome.NO_LONGER_CURRENT
            }
            val current = db.jobPostDao().getJobById(payload.jobId)
                ?: return@withTransaction failInsideTransaction(action, FAILURE_MISSING_JOB)
            val currentState = JobStatusVocabulary.canonical(current.status)?.value
            val expectedState = JobStatusVocabulary.canonical(payload.expectedStoredStatus)?.value
            when {
                currentState == target.value -> {
                    // A concurrent local update can make the row reflect the server-confirmed target
                    // before this outbox commits. Preserve one audit entry under the stable transition
                    // id, including after an unknown remote outcome/restart, then resolve the action.
                    val auditId = "status_${payload.transitionId}"
                    if (db.jobStatusAuditDao().getAuditEntry(auditId) == null) {
                        db.jobStatusAuditDao().insertAuditEntry(
                            JobStatusAuditEntity(
                                id = auditId,
                                jobId = payload.jobId,
                                fromStatus = payload.expectedStoredStatus,
                                toStatus = target.value,
                                changedBy = payload.actorUid,
                                reason = payload.reason
                            )
                        )
                    }
                    db.pendingActionDao().deleteAction(action.id)
                    Outcome.SUCCESS
                }
                currentState != expectedState -> failInsideTransaction(action, FAILURE_LOCAL_CONFLICT, immediate = true)
                else -> {
                    if (db.jobPostDao().compareAndSetStatus(current.id, current.status, target.value) != 1) {
                        return@withTransaction failInsideTransaction(action, FAILURE_LOCAL_CONFLICT, immediate = true)
                    }
                    db.jobStatusAuditDao().insertAuditEntry(
                        JobStatusAuditEntity(
                            id = "status_${payload.transitionId}",
                            jobId = payload.jobId,
                            fromStatus = current.status,
                            toStatus = target.value,
                            changedBy = payload.actorUid,
                            reason = payload.reason
                        )
                    )
                    db.pendingActionDao().deleteAction(action.id)
                    Outcome.SUCCESS
                }
            }
        }

    private suspend fun fail(
        action: PendingActionEntity,
        reason: String,
        immediate: Boolean = false
    ): Outcome = db.withTransaction {
        if (db.pendingActionDao().getActionById(action.id) != action) {
            return@withTransaction Outcome.NO_LONGER_CURRENT
        }
        failInsideTransaction(action, reason, immediate)
    }

    private suspend fun failInsideTransaction(
        action: PendingActionEntity,
        reason: String,
        immediate: Boolean = false
    ): Outcome {
        val next = if (immediate) action.retryCount else action.retryCount + 1
        val failed = immediate || next >= action.maxRetries
        db.pendingActionDao().updateActionStatus(
            action.id,
            if (failed) "FAILED" else "PENDING",
            next,
            reason
        )
        return if (failed) Outcome.ABANDONED else Outcome.RETRY
    }

    private fun matchesActionId(id: String, payload: Payload): Boolean =
        id == actionId(payload.jobId) || id == "$ACTION_PREFIX${payload.transitionId}"

    private fun encode(payload: Payload): String = JSONObject()
        .put("transitionId", payload.transitionId)
        .put("jobId", payload.jobId)
        .put("expectedStoredStatus", payload.expectedStoredStatus)
        .put("targetStatus", payload.targetStatus)
        .put("actorUid", payload.actorUid)
        .put("reason", payload.reason)
        .toString()

    private fun decode(json: String): Payload {
        val value = JSONObject(json)
        return Payload(
            transitionId = value.getString("transitionId"),
            jobId = value.getString("jobId"),
            expectedStoredStatus = value.getString("expectedStoredStatus"),
            targetStatus = value.getString("targetStatus"),
            actorUid = value.getString("actorUid"),
            reason = value.optString("reason", "")
        )
    }
}
