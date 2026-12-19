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

    /** Serialize draft recovery with logout/cache purge; queued work from an earlier session fails closed. */
    suspend fun <T> withPrivateState(expectedUid: String, action: suspend () -> T): T {
        val expectedGeneration = generation
        return mutex.withLock {
            check(expectedUid.isNotBlank() && currentUid() == expectedUid && generation == expectedGeneration)
            action().also { check(currentUid() == expectedUid && generation == expectedGeneration) }
        }
    }

    suspend fun send(jobId: String, text: String): Boolean = try {
        withTimeoutOrNull(timeoutMs) { sendIntent(jobId, text) } == true
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        false
    }

    private suspend fun sendIntent(jobId: String, text: String): Boolean {
        val uid = currentUid()?.takeIf { it.isNotBlank() } ?: return false
        if (jobId.isBlank() || '/' in jobId || text.isBlank()) return false
        val key = Key(uid, jobId, text)
        val (intent, flight, ownsFlight) = mutex.withLock {
            val entry = pending[key] ?: run {
                val restored = store.getOrCreate(ChatSendRequest(newId(), jobId, uid, text, now()))
                check(restored.senderId == uid && restored.jobId == jobId && restored.text == text &&
                    restored.messageId.isNotBlank() && '/' !in restored.messageId && restored.timestamp > 0) {
                    "Chat recovery intent does not match this request"
                }
                Pending(restored, generation).also { pending[key] = it }
            }
            val existing = entry.flight
            if (existing != null) Triple(entry, existing, false)
            else {
                val created = CompletableDeferred<Boolean>()
                entry.flight = created
                Triple(entry, created, true)
            }
        }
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
