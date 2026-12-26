package com.example.data.repository

import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.PendingActionEntity
import com.example.data.remote.ChatIntentStore
import com.example.data.remote.ChatSendRequest
import com.example.data.remote.chatTimestamp
import java.security.MessageDigest
import org.json.JSONObject

/**
 * FULL-029: reuse the existing local queue table without a schema change or automatic send replay.
 * AWAITING_ACK is deliberately NOT PENDING/FAILED: the generic drain must not replay, cap, discard or
 * relabel an uncertain chat commit. Logout/account deletion still purge this private local cache.
 */
class RoomChatIntentStore(private val db: AppDatabase) : ChatIntentStore {
    private companion object {
        const val ACTION_TYPE = "CHAT_SEND_INTENT"
        const val AWAITING_ACK = "AWAITING_ACK"
        const val MAX_PENDING_INTENTS = 200
    }

    private fun key(senderId: String, jobId: String, text: String): String {
        require(senderId.isNotBlank() && jobId.isNotBlank() && '/' !in jobId && text.isNotBlank())
        val material = listOf(senderId, jobId, text).joinToString("") { "${it.length}:$it" }
        val digest = MessageDigest.getInstance("SHA-256").digest(material.toByteArray(Charsets.UTF_8))
        return "chat_intent_" + digest.joinToString("") { "%02x".format(it.toInt() and 255) }
    }

    private fun key(request: ChatSendRequest): String = key(request.senderId, request.jobId, request.text)

    private fun decode(row: PendingActionEntity): ChatSendRequest {
        check(row.actionType == ACTION_TYPE && row.status == AWAITING_ACK) { "Chat recovery row conflict" }
        val data = JSONObject(row.payloadJson)
        fun text(field: String) = data.get(field) as? String ?: error("Invalid chat recovery field")
        val request = ChatSendRequest(
            messageId = text("messageId"),
            jobId = text("jobId"),
            senderId = text("senderId"),
            text = text("text"),
            timestamp = chatTimestamp(data.get("timestamp"))
        )
        check(request.messageId.isNotBlank() && '/' !in request.messageId && request.text.isNotBlank() &&
            row.id == key(request)) { "Chat recovery identity conflict" }
        return request
    }

    override suspend fun getOrCreate(candidate: ChatSendRequest): ChatSendRequest = db.withTransaction {
        val id = key(candidate)
        val prior = db.pendingActionDao().getActionById(id)
        if (prior != null) return@withTransaction decode(prior).also { restored ->
            check(restored.senderId == candidate.senderId && restored.jobId == candidate.jobId && restored.text == candidate.text) {
                "Chat recovery binding conflict"
            }
        }
        val outstanding = db.pendingActionDao().getActionsByTypeAndStatus(
            ACTION_TYPE, AWAITING_ACK, MAX_PENDING_INTENTS + 1
        )
        check(outstanding.size < MAX_PENDING_INTENTS) {
            "Too many unconfirmed chat messages to create another send"
        }
        val payload = JSONObject().put("messageId", candidate.messageId).put("jobId", candidate.jobId)
            .put("senderId", candidate.senderId).put("text", candidate.text).put("timestamp", candidate.timestamp)
        db.pendingActionDao().insertAction(PendingActionEntity(
            id = id, actionType = ACTION_TYPE, payloadJson = payload.toString(),
            status = AWAITING_ACK, createdAt = candidate.timestamp
        ))
        candidate
    }

    /** Read-only lookup for explicit retry. Missing intent means no send should be attempted. */
    override suspend fun getPending(senderId: String, jobId: String, text: String): ChatSendRequest? =
        db.pendingActionDao().getActionById(key(senderId, jobId, text))?.let { row ->
            decode(row).also { request ->
                check(request.senderId == senderId && request.jobId == jobId && request.text == text) {
                    "Chat recovery binding conflict"
                }
            }
        }

    /**
     * Return only this account's intents for this conversation. The underlying query is bounded before
     * filtering, and overflow refuses rather than silently hiding an older uncertain message. No send,
     * acknowledgement or cleanup is performed by this read.
     */
    override suspend fun listPending(senderId: String, jobId: String): List<ChatSendRequest> = db.withTransaction {
        require(senderId.isNotBlank() && jobId.isNotBlank() && '/' !in jobId)
        val rows = db.pendingActionDao().getActionsByTypeAndStatus(ACTION_TYPE, AWAITING_ACK, MAX_PENDING_INTENTS + 1)
        check(rows.size <= MAX_PENDING_INTENTS) { "Too many unconfirmed chat messages to recover safely" }
        rows.mapNotNull { row ->
            val identity = try {
                JSONObject(row.payloadJson)
            } catch (_: Exception) {
                error("Invalid chat recovery record")
            }
            val storedSender = identity.opt("senderId") as? String
                ?: error("Unbound chat recovery record")
            val storedJob = identity.opt("jobId") as? String
                ?: error("Unbound chat recovery record")
            if (storedSender != senderId || storedJob != jobId) return@mapNotNull null
            decode(row).also { request ->
                check(request.senderId == senderId && request.jobId == jobId) { "Chat recovery binding conflict" }
            }
        }.sortedWith(compareBy<ChatSendRequest> { it.timestamp }.thenBy { it.messageId })
    }

    override suspend fun acknowledge(request: ChatSendRequest) = db.withTransaction {
        val id = key(request)
        val row = db.pendingActionDao().getActionById(id) ?: return@withTransaction
        // A stale acknowledgement must not delete a replacement with different immutable fields.
        check(decode(row) == request) { "Chat recovery acknowledgement conflict" }
        RoomChatDraftStore(db).clearIfMatches(request.senderId, request.jobId, request.text)
        db.pendingActionDao().deleteAction(id)
    }
}
