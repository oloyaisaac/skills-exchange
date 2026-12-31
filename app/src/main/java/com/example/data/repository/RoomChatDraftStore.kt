package com.example.data.repository

import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.PendingActionEntity
import java.security.MessageDigest
import org.json.JSONObject

/** Private composer recovery, not a send queue or a delivery receipt. Purged with pending_actions. */
class RoomChatDraftStore(private val db: AppDatabase) {
    private fun key(uid: String, jobId: String): String {
        require(uid.isNotBlank() && jobId.isNotBlank() && '/' !in jobId)
        val material = "${uid.length}:$uid${jobId.length}:$jobId"
        val digest = MessageDigest.getInstance("SHA-256").digest(material.toByteArray(Charsets.UTF_8))
        return "chat_draft_" + digest.joinToString("") { "%02x".format(it.toInt() and 255) }
    }

    suspend fun load(uid: String, jobId: String): String {
        val row = db.pendingActionDao().getActionById(key(uid, jobId)) ?: return ""
        check(row.actionType == "CHAT_COMPOSER_DRAFT" && row.status == "DRAFT") { "Chat draft row conflict" }
        val data = JSONObject(row.payloadJson)
        check(data.get("uid") == uid && data.get("jobId") == jobId) { "Chat draft binding conflict" }
        return data.get("text") as? String ?: error("Invalid chat draft text")
    }

    suspend fun save(uid: String, jobId: String, text: String) = db.withTransaction {
        val id = key(uid, jobId)
        // A corrupt/conflicting row is not permission to overwrite private recovery evidence.
        load(uid, jobId)
        if (text.isEmpty()) db.pendingActionDao().deleteAction(id)
        else db.pendingActionDao().insertAction(PendingActionEntity(
            id = id, actionType = "CHAT_COMPOSER_DRAFT", status = "DRAFT",
            payloadJson = JSONObject().put("uid", uid).put("jobId", jobId).put("text", text).toString()
        ))
    }

    /** Called in the SAME Room transaction as exact intent acknowledgement. Preserve newer edits. */
    suspend fun clearIfMatches(uid: String, jobId: String, acknowledgedText: String) = db.withTransaction {
        if (load(uid, jobId) == acknowledgedText) db.pendingActionDao().deleteAction(key(uid, jobId))
    }
}
