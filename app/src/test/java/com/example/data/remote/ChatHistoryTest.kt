package com.example.data.remote

import org.junit.Test

class ChatHistoryTest {
    @Test fun numericTimestampContract() = ChatHistoryScenarios.numericTimestampContract()
    @Test fun olderPagesAndLiveTailMerge() = ChatHistoryScenarios.olderPagesAndLiveTailMerge()
    @Test fun equalTimestampsUseDocumentNames() = ChatHistoryScenarios.equalTimestampsUseDocumentNames()
    @Test fun overlappingPagesAndMetadataUpdatesDeduplicate() = ChatHistoryScenarios.overlappingPagesAndMetadataUpdatesDeduplicate()
    @Test fun advancingTailDoesNotDiscardLoadedMessages() = ChatHistoryScenarios.advancingTailDoesNotDiscardLoadedMessages()
    @Test fun lateBackdatedMessageIsOrderedWithoutLosingHistory() = ChatHistoryScenarios.lateBackdatedMessageIsOrderedWithoutLosingHistory()
    @Test fun malformedBatchCannotPartiallyReplaceHistory() = ChatHistoryScenarios.malformedBatchCannotPartiallyReplaceHistory()
}
