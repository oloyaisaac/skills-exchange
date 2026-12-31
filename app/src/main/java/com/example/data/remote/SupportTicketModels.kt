package com.example.data.remote

/** A compact customer or operator queue row returned by the support-ticket callables. */
data class SupportTicketSummary(
    val reference: String,
    val subject: String,
    val status: String,
    val createdAt: Long,
    val updatedAt: Long,
)

data class SupportTicketList(
    val tickets: List<SupportTicketSummary>,
    val hasMore: Boolean,
)

data class SupportTicketMessage(
    val id: String,
    val authorKind: String,
    val message: String,
    val createdAt: Long,
)

data class SupportTicketThread(
    val ticket: SupportTicketSummary,
    val messageCount: Long,
    val messages: List<SupportTicketMessage>,
    val hasMoreOlderMessages: Boolean,
)

data class SupportTicketMutation(
    val reference: String,
    val status: String,
    val duplicate: Boolean,
)

/** Defensive parser for callable payloads; malformed "success" responses are surfaced as failures. */
object SupportTicketPayloadParser {
    private val referencePattern = Regex("^SUP-[0-9]{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3,}$")
    private val knownStatuses = setOf("OPEN", "IN_PROGRESS", "WAITING_FOR_USER", "CLOSED")

    fun parseList(payload: Map<*, *>?): SupportTicketList? {
        payload ?: return null
        val rows = payload["tickets"] as? List<*> ?: return null
        val tickets = rows.mapNotNull(::parseSummary)
        if (tickets.size != rows.size) return null
        return SupportTicketList(tickets, payload["hasMore"] as? Boolean ?: false)
    }

    fun parseThread(payload: Map<*, *>?): SupportTicketThread? {
        payload ?: return null
        val ticket = parseSummary(payload["ticket"]) ?: return null
        val ticketMap = payload["ticket"] as? Map<*, *> ?: return null
        val messageCount = safeInteger(ticketMap["messageCount"]) ?: return null
        if (messageCount < 0) return null
        val rows = payload["messages"] as? List<*> ?: return null
        val messages = rows.mapNotNull(::parseMessage)
        if (messages.size != rows.size) return null
        return SupportTicketThread(
            ticket = ticket,
            messageCount = messageCount,
            messages = messages,
            hasMoreOlderMessages = payload["hasMoreOlderMessages"] as? Boolean ?: false,
        )
    }

    fun parseMutation(payload: Map<*, *>?): SupportTicketMutation? {
        payload ?: return null
        val reference = payload["reference"] as? String ?: return null
        val status = payload["status"] as? String ?: return null
        if (!referencePattern.matches(reference) || status !in knownStatuses) return null
        return SupportTicketMutation(reference, status, payload["duplicate"] as? Boolean ?: false)
    }

    private fun parseSummary(raw: Any?): SupportTicketSummary? {
        val row = raw as? Map<*, *> ?: return null
        val reference = row["reference"] as? String ?: return null
        val subject = row["subject"] as? String ?: return null
        val status = row["status"] as? String ?: return null
        if (!referencePattern.matches(reference) || status !in knownStatuses) return null
        val createdAt = safeInteger(row["createdAt"]) ?: return null
        val updatedAt = safeInteger(row["updatedAt"]) ?: return null
        return SupportTicketSummary(reference, subject, status, createdAt, updatedAt)
    }

    private fun parseMessage(raw: Any?): SupportTicketMessage? {
        val row = raw as? Map<*, *> ?: return null
        val id = row["id"] as? String ?: return null
        val authorKind = row["authorKind"] as? String ?: return null
        val message = row["message"] as? String ?: return null
        val createdAt = safeInteger(row["createdAt"]) ?: return null
        if (id.isBlank() || authorKind !in setOf("CUSTOMER", "SUPPORT") || message.isBlank()) return null
        return SupportTicketMessage(id, authorKind, message, createdAt)
    }

    private fun safeInteger(value: Any?): Long? {
        val number = (value as? Number)?.toDouble() ?: return null
        if (!number.isFinite() || number < 0.0 || number > 9_007_199_254_740_991.0 || number % 1.0 != 0.0) return null
        return number.toLong()
    }
}
