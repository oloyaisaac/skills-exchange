import com.example.data.remote.ChatSendScenarios
import com.example.data.remote.ChatHistoryScenarios
import kotlinx.coroutines.runBlocking

/** Runs the SAME pure scenarios as ChatSendCoordinatorTest, not the Android/Firebase/Compose suite. */
fun main() = runBlocking {
    val cases: List<Pair<String, suspend () -> Unit>> = listOf(
        "draft access identity and purge ordering" to { ChatSendScenarios.draftAccessIsAccountBoundAndSerializedWithPurge() },
        "acknowledgement and purge ordering" to { ChatSendScenarios.acknowledgementCannotRacePrivateCachePurge() },
        "private cache purge invalidates an older flight" to { ChatSendScenarios.privateCachePurgeInvalidatesOlderFlights() },
        "repository recreation reuses durable intent" to { ChatSendScenarios.recreationReusesPersistedIntent() },
        "persistence failure prevents transport" to { ChatSendScenarios.persistenceFailureNeverStartsTransport() },
        "invalid candidate never persists or transports" to { ChatSendScenarios.invalidCandidateNeverPersistsOrTransports() },
        "recovery reads are account/conversation bound" to { ChatSendScenarios.recoveryReadsAreBoundToTheAuthenticatedConversation() },
        "forged persisted intent" to { ChatSendScenarios.forgedRestoredIntentNeverStartsTransport() },
        "acknowledgement cleanup recovery" to { ChatSendScenarios.cleanupFailureRemainsRecoverable() },
        "numeric timestamp contract" to { ChatHistoryScenarios.numericTimestampContract() },
        "older history pages" to { ChatHistoryScenarios.olderPagesAndLiveTailMerge() },
        "equal-timestamp document ordering" to { ChatHistoryScenarios.equalTimestampsUseDocumentNames() },
        "overlapping history pages" to { ChatHistoryScenarios.overlappingPagesAndMetadataUpdatesDeduplicate() },
        "advancing live tail" to { ChatHistoryScenarios.advancingTailDoesNotDiscardLoadedMessages() },
        "backdated message ordering" to { ChatHistoryScenarios.lateBackdatedMessageIsOrderedWithoutLosingHistory() },
        "malformed history batch" to { ChatHistoryScenarios.malformedBatchCannotPartiallyReplaceHistory() },
        "invalid identity/draft" to { ChatSendScenarios.invalidIdentityAndDraft() },
        "uncertain retry ID and acknowledged new intent" to { ChatSendScenarios.uncertainRetryKeepsIdentity() },
        "transport exception" to { ChatSendScenarios.exceptionsStayUnconfirmed() },
        "caller cancellation" to { ChatSendScenarios.cancellationKeepsIntent() },
        "timeout" to { ChatSendScenarios.timeoutKeepsIntent() },
        "concurrent single flight" to { ChatSendScenarios.concurrentRequestsShareTransport() },
        "account switch" to { ChatSendScenarios.accountSwitchDoesNotAcknowledgeOrReuse() },
        "job/draft isolation" to { ChatSendScenarios.distinctJobsAndDraftsNeverShareIntent() },
        "waiter cancellation" to { ChatSendScenarios.cancellingWaiterDoesNotCancelWriter() }
    )
    for ((name, check) in cases) {
        check()
        println("PASS: $name")
    }
    println("${cases.size} pure chat send/history scenarios passed; no Android/Firestore acceptance claim.")
}
