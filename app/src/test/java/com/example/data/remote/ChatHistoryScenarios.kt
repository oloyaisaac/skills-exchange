package com.example.data.remote

/** Executed by both JUnit wrappers and the standalone production-source Kotlin runner. */
object ChatHistoryScenarios {
    private fun row(id: String, time: Long, text: String = id) = ChatHistoryItem(id, time, text)

    fun numericTimestampContract() {
        for (value in listOf<Number>(1L, 1234, 1234.0, 9_007_199_254_740_991L)) {
            check(chatTimestamp(value) == value.toLong())
        }
        for (value in listOf(null, "1234", 0L, -1L, 0.1, Double.NaN, Double.POSITIVE_INFINITY,
            9_007_199_254_740_992L, Long.MAX_VALUE)) {
            check(runCatching { chatTimestamp(value) }.isFailure) { "Accepted invalid timestamp: $value" }
        }
    }

    fun olderPagesAndLiveTailMerge() {
        val newest = (201..400).map { row("m-$it", it.toLong()) }
        val previous = (101..200).map { row("m-$it", it.toLong()) }
        val first = (1..100).map { row("m-$it", it.toLong()) }
        var history = mergeChatHistory(emptyList(), newest)
        history = mergeChatHistory(history, previous)
        history = mergeChatHistory(history, first)
        check(history.size == 400)
        check(history.map { it.timestamp } == (1L..400L).toList())
    }

    fun equalTimestampsUseDocumentNames() {
        // UTF-16 puts the supplementary character before the BMP character; Firestore UTF-8 does NOT.
        val bmp = "\uE000"
        val supplementary = "\uD800\uDC00"
        val history = mergeChatHistory(emptyList(), listOf(row(supplementary, 1), row("b", 1), row(bmp, 1), row("a", 1)))
        check(history.map { it.id } == listOf("a", "b", bmp, supplementary))
        val cursor = ChatHistoryCursor(history.first().id, history.first().timestamp)
        check(cursor.id == "a" && cursor.timestamp == 1L)
    }

    fun overlappingPagesAndMetadataUpdatesDeduplicate() {
        var history = mergeChatHistory(emptyList(), listOf(row("a", 1), row("b", 2, "old label")))
        history = mergeChatHistory(history, listOf(row("a", 1), row("b", 2, "new label"), row("c", 3)))
        check(history.map { it.id } == listOf("a", "b", "c"))
        check(history[1].value == "new label")
    }

    fun advancingTailDoesNotDiscardLoadedMessages() {
        val history = mergeChatHistory((1..300).map { row("m-$it", it.toLong()) },
            (202..401).map { row("m-$it", it.toLong()) })
        check(history.size == 401)
        check(history.first().timestamp == 1L && history.last().timestamp == 401L)
    }

    fun lateBackdatedMessageIsOrderedWithoutLosingHistory() {
        val initial = listOf(row("a", 1), row("c", 3))
        val merged = mergeChatHistory(initial, listOf(row("b", 2), row("c", 3)))
        check(merged.map { it.id } == listOf("a", "b", "c"))
        check(initial.map { it.id } == listOf("a", "c")) // input remains unchanged
    }

    fun malformedBatchCannotPartiallyReplaceHistory() {
        val initial = listOf(row("good", 1))
        for (bad in listOf(row("nested/id", 2), row(" ", 2), row("bad-time", 0))) {
            check(runCatching { mergeChatHistory(initial, listOf(row("other", 2), bad)) }.isFailure)
            check(initial == listOf(row("good", 1)))
        }
    }
}
