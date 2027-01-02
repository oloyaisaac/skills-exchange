package com.example.data.remote

/** Display-only history; none of these values confer write or participant authority. */
data class ChatHistoryCursor(val id: String, val timestamp: Long)
data class ChatHistoryItem<T>(val id: String, val timestamp: Long, val value: T)
data class ChatHistoryPage<T>(val items: List<T>, val hasMore: Boolean)
data class ChatHistoryRead<T>(
    val items: List<T> = emptyList(),
    val fromCache: Boolean = false,
    val failed: Boolean = false
)

/** Numeric epoch millis are the existing chat wire contract. Never invent "now" for malformed data. */
fun chatTimestamp(value: Any?): Long {
    require(value is Number) { "Invalid chat timestamp" }
    val n = value.toDouble()
    require(n.isFinite() && n > 0 && n <= 9_007_199_254_740_991.0 && n % 1.0 == 0.0) {
        "Invalid chat timestamp"
    }
    return n.toLong()
}

/** Firestore orders document names by UTF-8 bytes, not Java UTF-16 code units. */
private fun compareChatDocumentIds(left: String, right: String): Int {
    val a = left.toByteArray(Charsets.UTF_8)
    val b = right.toByteArray(Charsets.UTF_8)
    for (i in 0 until minOf(a.size, b.size)) {
        val compared = (a[i].toInt() and 255).compareTo(b[i].toInt() and 255)
        if (compared != 0) return compared
    }
    return a.size.compareTo(b.size)
}

/**
 * Merge a bounded live tail or a cursor page without dropping displaced/previously loaded history.
 * Called only in one conversation/viewer scope. Exact document IDs deduplicate overlapping pages;
 * timestamp AND document ID preserve the server's order, including equal-millisecond messages.
 */
fun <T> mergeChatHistory(
    current: List<ChatHistoryItem<T>>,
    incoming: List<ChatHistoryItem<T>>
): List<ChatHistoryItem<T>> {
    val byId = linkedMapOf<String, ChatHistoryItem<T>>()
    for (row in current + incoming) {
        require(row.id.isNotBlank() && '/' !in row.id) { "Invalid chat document ID" }
        chatTimestamp(row.timestamp)
        byId[row.id] = row
    }
    return byId.values.sortedWith { a, b ->
        val time = a.timestamp.compareTo(b.timestamp)
        if (time != 0) time else compareChatDocumentIds(a.id, b.id)
    }
}
