package com.example.data.remote

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.coroutineScope

/** Pure scenarios shared by JUnit and the no-Android runner; actual production coordinator, no SDK stubs. */
object ChatSendScenarios {
    suspend fun invalidIdentityAndDraft() {
        var uid: String? = null
        var writes = 0
        val sender = ChatSendCoordinator({ uid }, { writes++; true })
        check(!sender.send("job", "hello"))
        uid = "owner"
        for ((job, text) in listOf("" to "hello", "nested/job" to "hello", "job" to " ")) {
            check(!sender.send(job, text))
        }
        check(writes == 0)
    }

    suspend fun uncertainRetryKeepsIdentity() {
        var clock = 100L
        var sequence = 0
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, {
            attempts += it
            attempts.size > 1
        }, newId = { "id-${++sequence}" }, now = { clock++ })
        check(!sender.send("job", "hello"))
        check(sender.send("job", "hello"))
        check(attempts.size == 2 && attempts[0] == attempts[1])
        check(attempts[0].senderId == "owner" && attempts[0].jobId == "job")
        // After a confirmed send, intentionally composing the same sentence is a NEW message.
        check(sender.send("job", "hello"))
        check(attempts[2].messageId != attempts[0].messageId)
        check(attempts[2].timestamp != attempts[0].timestamp)
    }

    suspend fun exceptionsStayUnconfirmed() {
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, {
            attempts += it
            if (attempts.size == 1) error("transport unavailable")
            true
        })
        check(!sender.send("job", "hello"))
        check(sender.send("job", "hello"))
        check(attempts[0] == attempts[1])
    }

    suspend fun cancellationKeepsIntent() {
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, {
            attempts += it
            if (attempts.size == 1) throw CancellationException("screen closed after submission")
            true
        })
        var cancelled = false
        try { sender.send("job", "hello") } catch (_: CancellationException) { cancelled = true }
        check(cancelled)
        check(sender.send("job", "hello"))
        check(attempts[0] == attempts[1])
    }

    suspend fun timeoutKeepsIntent() {
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, {
            attempts += it
            if (attempts.size == 1) awaitCancellation()
            true
        }, timeoutMs = 50)
        check(!sender.send("job", "hello"))
        check(sender.send("job", "hello"))
        check(attempts[0] == attempts[1])
    }

    suspend fun concurrentRequestsShareTransport() = coroutineScope {
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        var writes = 0
        val sender = ChatSendCoordinator({ "owner" }, {
            writes++
            entered.complete(Unit)
            release.await()
            true
        })
        val first = async { sender.send("job", "hello") }
        entered.await()
        val secondEntered = CompletableDeferred<Unit>()
        val second = async {
            secondEntered.complete(Unit)
            sender.send("job", "hello")
        }
        secondEntered.await() // same dispatcher: second runs through its next suspension first
        release.complete(Unit)
        check(first.await() && second.await())
        check(writes == 1)
    }

    suspend fun accountSwitchDoesNotAcknowledgeOrReuse() {
        var uid = "owner"
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ uid }, {
            attempts += it
            if (attempts.size == 1) uid = "other"
            true
        })
        check(!sender.send("job", "hello"))
        check(sender.send("job", "hello"))
        check(attempts[1].senderId == "other")
        check(attempts[0].messageId != attempts[1].messageId)
        uid = "owner"
        check(sender.send("job", "hello"))
        check(attempts[0] == attempts[2])
    }

    suspend fun distinctJobsAndDraftsNeverShareIntent() {
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, { attempts += it; false })
        check(!sender.send("job", "hello"))
        check(!sender.send("other-job", "hello"))
        check(!sender.send("job", "different"))
        check(attempts.map { it.messageId }.distinct().size == 3)
    }

    suspend fun cancellingWaiterDoesNotCancelWriter() = coroutineScope {
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        var writes = 0
        val sender = ChatSendCoordinator({ "owner" }, {
            writes++; entered.complete(Unit); release.await(); true
        })
        val writer = async { sender.send("job", "hello") }
        entered.await()
        val waiting = CompletableDeferred<Unit>()
        val waiter = async { waiting.complete(Unit); sender.send("job", "hello") }
        waiting.await()
        waiter.cancelAndJoin()
        release.complete(Unit)
        check(writer.await())
        check(writes == 1)
    }
    private class SharedIntentStore : ChatIntentStore {
        private val records = mutableMapOf<Triple<String, String, String>, ChatSendRequest>()
        var failCleanup = false
        fun clear() = records.clear()
        override suspend fun getOrCreate(candidate: ChatSendRequest): ChatSendRequest =
            records.getOrPut(Triple(candidate.senderId, candidate.jobId, candidate.text)) { candidate }
        override suspend fun getPending(senderId: String, jobId: String, text: String): ChatSendRequest? =
            records[Triple(senderId, jobId, text)]
        override suspend fun listPending(senderId: String, jobId: String): List<ChatSendRequest> =
            records.values.filter { it.senderId == senderId && it.jobId == jobId }.sortedBy { it.timestamp }
        override suspend fun acknowledge(request: ChatSendRequest) {
            if (failCleanup) error("disk write failed")
            val key = Triple(request.senderId, request.jobId, request.text)
            val existing = records[key] ?: return
            check(existing == request)
            records.remove(key)
        }
    }

    suspend fun recreationReusesPersistedIntent() {
        val store = SharedIntentStore()
        val attempts = mutableListOf<ChatSendRequest>()
        val first = ChatSendCoordinator({ "owner" }, { attempts += it; false }, newId = { "first" }, store = store)
        check(!first.send("job", "hello"))
        var replacementIdsAllocated = 0
        val recreated = ChatSendCoordinator({ "owner" }, { attempts += it; true },
            newId = { "second-${++replacementIdsAllocated}" }, store = store)

        val recovered = recreated.pendingFor("job", "owner")
        check(recovered == listOf(attempts.single()))
        check(attempts.size == 1 && replacementIdsAllocated == 0) // reads never replay or allocate
        check(!recreated.retryPending(recovered.single().copy(messageId = "stale-id")))
        check(attempts.size == 1 && replacementIdsAllocated == 0) // stale cards do not become new sends

        check(recreated.retryPending(recovered.single()))
        check(attempts[0] == attempts[1] && attempts[1].messageId == "first")
        check(replacementIdsAllocated == 0) // retry uses only the exact row already on disk
        check(recreated.pendingFor("job", "owner").isEmpty())
        check(recreated.send("job", "hello"))
        check(attempts[2].messageId == "second-1") // composing the same text after acknowledgement is new
        check(replacementIdsAllocated == 1)
    }

    suspend fun persistenceFailureNeverStartsTransport() {
        var writes = 0
        val store = object : ChatIntentStore {
            override suspend fun getOrCreate(candidate: ChatSendRequest): ChatSendRequest = error("disk full")
            override suspend fun acknowledge(request: ChatSendRequest) = error("must not acknowledge")
        }
        val sender = ChatSendCoordinator({ "owner" }, { writes++; true }, store = store)
        check(!sender.send("job", "hello"))
        check(writes == 0)
    }

    suspend fun invalidCandidateNeverPersistsOrTransports() {
        var persisted = 0
        var transported = 0
        val store = object : ChatIntentStore {
            override suspend fun getOrCreate(candidate: ChatSendRequest): ChatSendRequest {
                persisted++
                return candidate
            }
            override suspend fun acknowledge(request: ChatSendRequest) = error("must not acknowledge")
        }
        val invalidId = ChatSendCoordinator({ "owner" }, { transported++; true }, newId = { "nested/id" }, store = store)
        check(!invalidId.send("job", "hello"))
        val invalidTime = ChatSendCoordinator({ "owner" }, { transported++; true }, now = { 0L }, store = store)
        check(!invalidTime.send("job", "hello"))
        check(persisted == 0 && transported == 0)
    }

    suspend fun recoveryReadsAreBoundToTheAuthenticatedConversation() {
        val store = SharedIntentStore()
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, { attempts += it; false }, store = store)
        check(!sender.send("job", "hello"))
        check(sender.pendingFor("job", "owner") == attempts)
        check(sender.pendingFor("other-job", "owner").isEmpty())
        var rejected = false
        try { sender.pendingFor("job", "stranger") } catch (_: IllegalStateException) { rejected = true }
        check(rejected && attempts.size == 1)
    }

    suspend fun forgedRestoredIntentNeverStartsTransport() {
        for (field in listOf("actor", "job", "text", "id", "timestamp")) {
            var writes = 0
            val store = object : ChatIntentStore {
                override suspend fun getOrCreate(candidate: ChatSendRequest) = when (field) {
                    "actor" -> candidate.copy(senderId = "other")
                    "job" -> candidate.copy(jobId = "other-job")
                    "text" -> candidate.copy(text = "different")
                    "id" -> candidate.copy(messageId = "nested/id")
                    else -> candidate.copy(timestamp = 0)
                }
                override suspend fun acknowledge(request: ChatSendRequest) = error("must not acknowledge")
            }
            val sender = ChatSendCoordinator({ "owner" }, { writes++; true }, store = store)
            check(!sender.send("job", "hello"))
            check(writes == 0)
        }
    }

    suspend fun cleanupFailureRemainsRecoverable() {
        val store = SharedIntentStore().apply { failCleanup = true }
        val attempts = mutableListOf<ChatSendRequest>()
        val first = ChatSendCoordinator({ "owner" }, { attempts += it; true }, store = store)
        check(!first.send("job", "hello"))
        store.failCleanup = false
        val recreated = ChatSendCoordinator({ "owner" }, { attempts += it; true }, store = store)
        check(recreated.send("job", "hello"))
        check(attempts[0] == attempts[1])
    }

    suspend fun privateCachePurgeInvalidatesOlderFlights() = coroutineScope {
        val store = SharedIntentStore()
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val attempts = mutableListOf<ChatSendRequest>()
        val sender = ChatSendCoordinator({ "owner" }, {
            attempts += it
            if (attempts.size == 1) { entered.complete(Unit); release.await() }
            true
        }, store = store)
        val olderSession = async { sender.send("job", "hello") }
        entered.await()
        sender.clearPrivateState { store.clear() }
        release.complete(Unit)
        // Even signing back in as the same UID cannot turn the old flight into current success.
        check(!olderSession.await())
        check(sender.send("job", "hello"))
        check(attempts[0].messageId != attempts[1].messageId)
    }

    suspend fun draftAccessIsAccountBoundAndSerializedWithPurge() = coroutineScope {
        var uid: String? = "owner"
        val sender = ChatSendCoordinator({ uid }, { true })
        var touched = false
        try { sender.withPrivateState("stranger") { touched = true }; error("wrong actor accepted")
        } catch (_: IllegalStateException) { check(!touched) }
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val events = mutableListOf<String>()
        val save = async { sender.withPrivateState("owner") {
            entered.complete(Unit); release.await(); events += "saved"
        } }
        entered.await()
        val purge = async { sender.clearPrivateState { events += "purged" } }
        release.complete(Unit)
        save.await(); purge.await()
        check(events == listOf("saved", "purged"))
        uid = null
        try { sender.withPrivateState("owner") { touched = true }; error("signed out access accepted")
        } catch (_: IllegalStateException) { check(!touched) }
    }

    suspend fun acknowledgementCannotRacePrivateCachePurge() = coroutineScope {
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val events = mutableListOf<String>()
        val store = object : ChatIntentStore {
            override suspend fun getOrCreate(candidate: ChatSendRequest) = candidate
            override suspend fun acknowledge(request: ChatSendRequest) {
                entered.complete(Unit); release.await(); events += "acknowledged"
            }
        }
        val sender = ChatSendCoordinator({ "owner" }, { true }, store = store)
        val send = async { sender.send("job", "hello") }
        entered.await()
        val purge = async { sender.clearPrivateState { events += "purged" } }
        release.complete(Unit)
        send.await(); purge.await()
        check(events == listOf("acknowledged", "purged"))
    }

}
