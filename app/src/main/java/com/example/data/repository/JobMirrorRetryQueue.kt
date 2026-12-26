package com.example.data.repository

import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.db.PendingActionEntity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Idempotent recovery for job document mirrors. */
class JobMirrorRetryQueue(private val db: AppDatabase) {
    companion object {
        const val ACTION_TYPE = "SYNC_JOB_POST"
        const val FAILURE_SYNC_NOT_CONFIRMED = "SYNC_NOT_CONFIRMED"
        const val FAILURE_MISSING_LOCAL_JOB = "MISSING_LOCAL_JOB"
        const val FAILURE_LOCAL_EDIT_DURING_RETRY = "LOCAL_EDIT_DURING_RETRY"
        const val FAILURE_ACTION_BINDING_CONFLICT = "ACTION_BINDING_CONFLICT"

        fun actionId(jobId: String): String = "sync_job_$jobId"
    }

    private val drainMutex = Mutex()

    /** Stable identity; a dead letter is not resurrected without an explicit user retry. */
    suspend fun enqueue(jobId: String): Boolean = db.withTransaction {
        require(jobId.isNotBlank() && '/' !in jobId)
        val id = actionId(jobId)
        val prior = db.pendingActionDao().getActionById(id)
        if (prior != null) {
            check(prior.actionType == ACTION_TYPE && prior.payloadJson == jobId) {
                "Job retry binding conflict"
            }
            return@withTransaction false
        }
        db.jobPostDao().getJobById(jobId)?.let { db.jobPostDao().setFirestoreMirrored(jobId, false) }
        db.pendingActionDao().insertAction(
            PendingActionEntity(id = id, actionType = ACTION_TYPE, payloadJson = jobId)
        )
        true
    }

    /** Adopt local rows whose mirror acknowledgement was never committed with the job. */
    suspend fun adoptUnmirrored(uid: String): Int {
        if (uid.isBlank()) return 0
        var adopted = 0
        for (job in db.jobPostDao().getUnmirroredJobs(uid)) {
            val created = db.withTransaction {
                val id = actionId(job.id)
                val prior = db.pendingActionDao().getActionById(id)
                if (prior != null) {
                    check(prior.actionType == ACTION_TYPE && prior.payloadJson == job.id) {
                        "Job retry binding conflict"
                    }
                    // Pending and failed rows both represent this same job. In particular, never
                    // resurrect a dead letter just because reconciliation ran again.
                    false
                } else {
                    db.pendingActionDao().insertAction(
                        PendingActionEntity(id = id, actionType = ACTION_TYPE, payloadJson = job.id)
                    )
                    true
                }
            }
            if (created) adopted++
        }
        return adopted
    }

    /** An explicit retry gets a fresh bounded budget but never removes or replaces the local job. */
    suspend fun retryFailed(jobId: String): Boolean = db.withTransaction {
        require(jobId.isNotBlank() && '/' !in jobId)
        val id = actionId(jobId)
        val action = db.pendingActionDao().getActionById(id) ?: return@withTransaction false
        check(action.actionType == ACTION_TYPE && action.payloadJson == jobId) {
            "Job retry binding conflict"
        }
        if (action.status != "FAILED" || db.jobPostDao().getJobById(jobId) == null) {
            return@withTransaction false
        }
        db.jobPostDao().setFirestoreMirrored(jobId, false)
        db.pendingActionDao().updateActionStatus(id, "PENDING", 0, null)
        true
    }

    data class Report(val attempted: Int, val succeeded: Int, val retryScheduled: Int, val abandoned: Int)
    private enum class Outcome { ACKNOWLEDGED, RETRY, ABANDONED, NO_LONGER_CURRENT }

    /** One bounded pass. Transport runs outside Room transactions and concurrent passes serialize. */
    suspend fun drain(sync: suspend (JobPostEntity) -> Boolean): Report = drainMutex.withLock {
        var attempted = 0
        var succeeded = 0
        var retryScheduled = 0
        var abandoned = 0
        // A local mirror acknowledgement is written only after Firestore accepts the stable job
        // document. If a stale failed row survives an interrupted UI refresh, that durable marker
        // is sufficient to resolve it without replaying or discarding the job.
        for (action in db.pendingActionDao().getActionsByType(ACTION_TYPE).filter { it.status == "FAILED" }) {
            db.withTransaction {
                val currentAction = db.pendingActionDao().getActionById(action.id)
                val currentJob = db.jobPostDao().getJobById(action.payloadJson)
                if (currentAction != null && currentAction == action && action.id == actionId(action.payloadJson) &&
                    currentAction.actionType == ACTION_TYPE && currentAction.payloadJson == action.payloadJson &&
                    currentJob?.firestoreMirrored == true
                ) {
                    db.pendingActionDao().deleteAction(action.id)
                }
            }
        }

        for (action in db.pendingActionDao().getPendingActionsList().filter { it.actionType == ACTION_TYPE }) {
            val job = db.jobPostDao().getJobById(action.payloadJson)
            attempted++
            val accepted = try {
                job != null && sync(job)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                false // An exception is unconfirmed; the stable document id makes a later retry safe.
            }
            val outcome = db.withTransaction {
                // Logout/purge or a replacement while transport was suspended is not this attempt's work.
                if (db.pendingActionDao().getActionById(action.id) != action) {
                    return@withTransaction Outcome.NO_LONGER_CURRENT
                }
                val current = db.jobPostDao().getJobById(action.payloadJson)
                if (accepted && current == job) {
                    db.jobPostDao().setFirestoreMirrored(action.payloadJson, true)
                    db.pendingActionDao().deleteAction(action.id)
                    Outcome.ACKNOWLEDGED
                } else if (accepted && current != null) {
                    // Only the older snapshot was acknowledged. Keep the newer local edit, ensure
                    // reconciliation still sees it, and do not spend retry budget on a local race.
                    db.jobPostDao().setFirestoreMirrored(current.id, false)
                    db.pendingActionDao().updateActionStatus(
                        action.id,
                        "PENDING",
                        action.retryCount,
                        FAILURE_LOCAL_EDIT_DURING_RETRY
                    )
                    Outcome.RETRY
                } else {
                    val next = action.retryCount + 1
                    val failed = next >= action.maxRetries
                    val failure = if (current == null) FAILURE_MISSING_LOCAL_JOB else FAILURE_SYNC_NOT_CONFIRMED
                    current?.let { db.jobPostDao().setFirestoreMirrored(it.id, false) }
                    db.pendingActionDao().updateActionStatus(
                        action.id,
                        if (failed) "FAILED" else "PENDING",
                        next,
                        failure
                    )
                    if (failed) Outcome.ABANDONED else Outcome.RETRY
                }
            }
            when (outcome) {
                Outcome.ACKNOWLEDGED -> succeeded++
                Outcome.RETRY -> retryScheduled++
                Outcome.ABANDONED -> abandoned++
                Outcome.NO_LONGER_CURRENT -> Unit
            }
        }
        Report(attempted, succeeded, retryScheduled, abandoned)
    }
}
