package com.example.data.repository

import androidx.room.withTransaction
import com.example.data.db.AppDatabase
import com.example.data.db.PendingActionEntity
import java.security.MessageDigest
import org.json.JSONObject

/** A locally journaled appeal call; it is never sent by the generic pending-action drain. */
data class DisputeAppealIntent(
    val accountUid: String,
    val disputeId: String,
    val action: String,
    /** Raise grounds or the fixed decision outcome, bound into the request identity. */
    val binding: String,
    val requestId: String
)

/**
 * FULL-029-style durable identity for appeal call retries, using the existing Room queue without a schema
 * change. The row is AWAITING_ACK rather than PENDING and has no background replay; a retry first reads
 * the authoritative server state and then reuses this exact request id only for the same bound input.
 */
class RoomDisputeAppealIntentStore(private val db: AppDatabase) {
    private companion object {
        const val ACTION_TYPE = "DISPUTE_APPEAL_INTENT"
        const val AWAITING_ACK = "AWAITING_ACK"
        const val MAX_PENDING_INTENTS = 100
        val requestIdPattern = Regex("^[A-Za-z0-9_-]{8,128}$")
    }

    private fun validIdentifier(value: String): Boolean =
        value.isNotBlank() && value.length <= 1_500 && value == value.trim() && value != "." && value != ".." &&
            value.none { it == '/' || it.code < 32 || it.code == 127 }

    private fun validate(intent: DisputeAppealIntent) {
        require(validIdentifier(intent.accountUid)) { "appeal_intent_account_invalid" }
        require(validIdentifier(intent.disputeId)) { "appeal_intent_dispute_invalid" }
        require(intent.action == "raise" || intent.action == "decide") { "appeal_intent_action_invalid" }
        require(intent.binding.isNotBlank() && intent.binding.length <= 2_000) { "appeal_intent_binding_invalid" }
        require(requestIdPattern.matches(intent.requestId)) { "appeal_intent_request_invalid" }
    }

    private fun actionId(intent: DisputeAppealIntent): String {
        validate(intent)
        val material = listOf(intent.accountUid, intent.disputeId, intent.action, intent.binding)
            .joinToString("") { "${it.length}:$it" }
        val digest = MessageDigest.getInstance("SHA-256").digest(material.toByteArray(Charsets.UTF_8))
        return "dispute_appeal_" + digest.joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }

    private fun payload(intent: DisputeAppealIntent): String = JSONObject()
        .put("accountUid", intent.accountUid)
        .put("disputeId", intent.disputeId)
        .put("action", intent.action)
        .put("binding", intent.binding)
        .put("requestId", intent.requestId)
        .toString()

    private fun decode(row: PendingActionEntity): DisputeAppealIntent {
        check(row.actionType == ACTION_TYPE && row.status == AWAITING_ACK) { "appeal_intent_row_conflict" }
        val json = try {
            JSONObject(row.payloadJson)
        } catch (_: Exception) {
            error("appeal_intent_payload_invalid")
        }
        fun text(key: String): String = json.opt(key) as? String ?: error("appeal_intent_field_invalid")
        val intent = DisputeAppealIntent(
            accountUid = text("accountUid"),
            disputeId = text("disputeId"),
            action = text("action"),
            binding = text("binding"),
            requestId = text("requestId")
        )
        check(row.id == actionId(intent)) { "appeal_intent_identity_conflict" }
        return intent
    }

    /** Return the original ID for an exact retry; changed account, case, action, or grounds get a new ID. */
    suspend fun getOrCreate(candidate: DisputeAppealIntent): DisputeAppealIntent = db.withTransaction {
        val id = actionId(candidate)
        val prior = db.pendingActionDao().getActionById(id)
        if (prior != null) {
            val restored = decode(prior)
            check(restored.copy(requestId = candidate.requestId) == candidate) { "appeal_intent_binding_conflict" }
            return@withTransaction restored
        }
        val outstanding = db.pendingActionDao().getActionsByTypeAndStatus(
            ACTION_TYPE,
            AWAITING_ACK,
            MAX_PENDING_INTENTS + 1
        )
        check(outstanding.size < MAX_PENDING_INTENTS) { "appeal_intent_limit_reached" }
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = id,
                actionType = ACTION_TYPE,
                payloadJson = payload(candidate),
                createdAt = System.currentTimeMillis(),
                retryCount = 0,
                maxRetries = 0,
                status = AWAITING_ACK
            )
        )
        candidate
    }

    /** Delete only after an authoritative server read resolves this exact local identity. */
    suspend fun acknowledge(intent: DisputeAppealIntent) = db.withTransaction {
        val row = db.pendingActionDao().getActionById(actionId(intent)) ?: return@withTransaction
        check(decode(row) == intent) { "appeal_intent_ack_conflict" }
        db.pendingActionDao().deleteAction(row.id)
    }
}
