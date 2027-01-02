package com.example.data.remote

import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** One immutable send intent. A retry must not allocate another Firestore document or timestamp. */
data class ChatSendRequest(
    val messageId: String,
    val jobId: String,
    val senderId: String,
    val text: String,
    val timestamp: Long
)

/**
 * FULL-029: acknowledgement, not a local insert, decides success. Production supplies a durable
 * intent store. Uncertain sends keep their ID for an explicit retry, including repository/process
 * recreation; concurrent callers share a flight. Different accounts never share an intent.
 * This is NOT an automatic background outbox or a promise of deduplication after logout/cache purge.
 */
class ChatSendCoordinator(
    private val currentUid: () -> String?,
    private val send: suspend (ChatSendRequest) -> Boolean,
    private val newId: () -> String = { UUID.randomUUID().toString() },
    private val now: () -> Long = { System.currentTimeMillis() },
    private val timeoutMs: Long = 20_000L,
    private val store: ChatIntentStore = VolatileChatIntentStore
) {
    private data class Key(val uid: String, val jobId: String, val text: String)
    private companion object {
        const val MAX_PENDING_INTENTS = 200
    }
    private class Pending(val request: ChatSendRequest, val generation: Long) {
        var flight: CompletableDeferred<Boolean>? = null
    }
    private val mutex = Mutex()
    private val pending = mutableMapOf<Key, Pending>()
    @Volatile private var generation = 0L

    /** Serialize cache purge with restoration; an older flight cannot acknowledge a newer session. */
    suspend fun clearPrivateState(clearStore: suspend () -> Unit) = mutex.withLock {
        generation++
        pending.values.forEach { it.flight?.complete(false) }
        pending.clear()
        clearStore()
    }

    /** Serialize draft/recovery reads with logout/cache purge; no read starts a send. */
    suspend fun <T> withPrivateState(expectedUid: String, action: suspend () -> T): T {
        val expectedGeneration = generation
        return mutex.withLock {
            check(expectedUid.isNotBlank() && currentUid() == expectedUid && generation == expectedGeneration)
            action().also { check(currentUid() == expectedUid && generation == expectedGeneration) }
        }
    }

    /** Read this conversation's unconfirmed intents for a signed-in owner; never retries automatically. */
    suspend fun pendingFor(jobId: String, expectedUid: String): List<ChatSendRequest> {
        val uid = currentUid()?.takeIf { it.isNotBlank() } ?: error("Chat account is unavailable")
        check(expectedUid.isNotBlank() && expectedUid == uid) { "Chat account changed" }
        check(jobId.isNotBlank() && '/' !in jobId) { "Invalid chat conversation" }
        return withPrivateState(uid) {
            val rows = store.listPending(uid, jobId)
            check(rows.size <= MAX_PENDING_INTENTS) { "Chat recovery list exceeded its bound" }
            val ids = mutableSetOf<String>()
            rows.forEach { request ->
                check(validRequest(request, uid, jobId) && ids.add(request.messageId)) {
                    "Chat recovery list is invalid"
                }
            }
            rows.sortedWith(compareBy<ChatSendRequest> { it.timestamp }.thenBy { it.messageId })
        }
    }

    suspend fun send(jobId: String, text: String): Boolean = try {
        withTimeoutOrNull(timeoutMs) { sendIntent(jobId, text, expected = null) } == true
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        false
    }

    /** Retry exactly one listed durable intent. A stale/missing row cannot allocate a replacement ID. */
    suspend fun retryPending(request: ChatSendRequest): Boolean = try {
        withTimeoutOrNull(timeoutMs) { sendIntent(request.jobId, request.text, expected = request) } == true
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        false
    }

    private fun validRequest(request: ChatSendRequest, uid: String, jobId: String): Boolean =
        request.senderId == uid && request.jobId == jobId && request.jobId.isNotBlank() && '/' !in request.jobId &&
            request.messageId.isNotBlank() && '/' !in request.messageId && request.text.isNotBlank() &&
            request.timestamp > 0 && request.timestamp <= 9_007_199_254_740_991L

    private suspend fun sendIntent(jobId: String, text: String, expected: ChatSendRequest?): Boolean {
        val uid = currentUid()?.takeIf { it.isNotBlank() } ?: return false
        if (jobId.isBlank() || '/' in jobId || text.isBlank()) return false
        if (expected != null && !validRequest(expected, uid, jobId)) return false
        val key = Key(uid, jobId, text)
        val prepared = mutex.withLock {
            val entry = pending[key] ?: run {
                val restored = if (expected == null) {
                    val candidate = ChatSendRequest(newId(), jobId, uid, text, now())
                    if (!validRequest(candidate, uid, jobId)) return@withLock null
                    store.getOrCreate(candidate)
                } else {
                    // Recovery must find the existing row, not even allocate a throwaway replacement ID.
                    store.getPending(uid, jobId, text) ?: return@withLock null
                }
                if (!validRequest(restored, uid, jobId) || restored.text != text ||
                    (expected != null && restored != expected)) return@withLock null
                Pending(restored, generation).also { pending[key] = it }
            }
            if (expected != null && entry.request != expected) return@withLock null
            val existing = entry.flight
            if (existing != null) Triple(entry, existing, false)
            else {
                val created = CompletableDeferred<Boolean>()
                entry.flight = created
                Triple(entry, created, true)
            }
        } ?: return false
        val (intent, flight, ownsFlight) = prepared
        if (!ownsFlight) return flight.await() && currentUid() == uid
        var confirmed = false
        try {
            // Authentication may have changed while restoring the durable intent.
            val acknowledged = intent.generation == generation && currentUid() == uid &&
                send(intent.request) && currentUid() == uid && intent.generation == generation
            if (acknowledged) {
                confirmed = mutex.withLock {
                    if (currentUid() != uid || intent.generation != generation) false
                    else {
                        store.acknowledge(intent.request)
                        currentUid() == uid && intent.generation == generation
                    }
                }
            }
            return confirmed
        } catch (cancelled: CancellationException) {
            // Cancellation says nothing about whether Firestore committed. Keep the same intent.
            throw cancelled
        } catch (_: Exception) {
            return false
        } finally {
            withContext(NonCancellable) {
                mutex.withLock {
                    if (confirmed && pending[key] === intent) pending.remove(key)
                    else intent.flight = null
                    flight.complete(confirmed)
                }
            }
        }
    }
}
