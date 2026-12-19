package com.example.data.repository

import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.db.PendingActionEntity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Recovery for existing job mirrors only. Never replays quotes, disputes or financial commands. */
class JobMirrorRetryQueue(private val db: AppDatabase) {
    private val drainMutex = Mutex()
    private val actionType = "SYNC_JOB_POST"

    /** Known-key lookup is not limited to the first page and must never resurrect a dead letter. */
    suspend fun enqueue(jobId: String): Boolean = db.withTransaction {
        require(jobId.isNotBlank() && '/' !in jobId)
        val id = "sync_job_$jobId"
        val prior = db.pendingActionDao().getActionById(id)
        if (prior != null) {
            check(prior.actionType == actionType && prior.payloadJson == jobId) { "Job retry binding conflict" }
            return@withTransaction false
        }
        db.pendingActionDao().insertAction(PendingActionEntity(id = id, actionType = actionType, payloadJson = jobId))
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
        for (action in db.pendingActionDao().getPendingActionsList().filter { it.actionType == actionType }) {
            val job = db.jobPostDao().getJobById(action.payloadJson)
            attempted++
            val accepted = try {
                job != null && sync(job)
            } catch (cancelled: CancellationException) { throw cancelled
            } catch (_: Exception) { false } // unconfirmed, not evidence that the server did nothing
            val outcome = db.withTransaction {
                // Logout/purge or a replacement while transport was suspended is not this attempt's work.
                if (db.pendingActionDao().getActionById(action.id) != action) return@withTransaction Outcome.NO_LONGER_CURRENT
                if (accepted) {
                    if (db.jobPostDao().getJobById(action.payloadJson) != job) {
                        // Only the older snapshot was acknowledged. Keep the newer edit and its retry budget.
                        Outcome.RETRY
                    } else {
                        db.pendingActionDao().deleteAction(action.id)
                        Outcome.ACKNOWLEDGED
                    }
                } else {
                    val next = action.retryCount + 1
                    val failed = next >= action.maxRetries
                    db.pendingActionDao().updateActionStatus(action.id, if (failed) "FAILED" else "PENDING", next)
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
