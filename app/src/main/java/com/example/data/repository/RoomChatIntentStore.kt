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
    private fun key(request: ChatSendRequest): String {
        val material = listOf(request.senderId, request.jobId, request.text).joinToString("") { "${it.length}:$it" }
        val digest = MessageDigest.getInstance("SHA-256").digest(material.toByteArray(Charsets.UTF_8))
        return "chat_intent_" + digest.joinToString("") { "%02x".format(it.toInt() and 255) }
    }

    private fun decode(row: PendingActionEntity): ChatSendRequest {
        check(row.actionType == "CHAT_SEND_INTENT" && row.status == "AWAITING_ACK") { "Chat recovery row conflict" }
        val data = JSONObject(row.payloadJson)
        fun text(field: String) = data.get(field) as? String ?: error("Invalid chat recovery field")
        return ChatSendRequest(text("messageId"), text("jobId"), text("senderId"), text("text"), chatTimestamp(data.get("timestamp")))
    }

    override suspend fun getOrCreate(candidate: ChatSendRequest): ChatSendRequest = db.withTransaction {
        val id = key(candidate)
        val prior = db.pendingActionDao().getActionById(id)
        if (prior != null) return@withTransaction decode(prior).also { restored ->
            check(restored.senderId == candidate.senderId && restored.jobId == candidate.jobId && restored.text == candidate.text) {
                "Chat recovery binding conflict"
            }
        }
        val payload = JSONObject().put("messageId", candidate.messageId).put("jobId", candidate.jobId)
            .put("senderId", candidate.senderId).put("text", candidate.text).put("timestamp", candidate.timestamp)
        db.pendingActionDao().insertAction(PendingActionEntity(
            id = id, actionType = "CHAT_SEND_INTENT", payloadJson = payload.toString(),
            status = "AWAITING_ACK", createdAt = candidate.timestamp
        ))
        candidate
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
