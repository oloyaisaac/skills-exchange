package com.example.data.remote

import kotlinx.coroutines.runBlocking
import org.junit.Test

class ChatSendCoordinatorTest {
    @Test fun invalidIdentityAndDraft() = runBlocking { ChatSendScenarios.invalidIdentityAndDraft() }
    @Test fun uncertainRetryKeepsIdentity() = runBlocking { ChatSendScenarios.uncertainRetryKeepsIdentity() }
    @Test fun exceptionsStayUnconfirmed() = runBlocking { ChatSendScenarios.exceptionsStayUnconfirmed() }
    @Test fun cancellationKeepsIntent() = runBlocking { ChatSendScenarios.cancellationKeepsIntent() }
    @Test fun timeoutKeepsIntent() = runBlocking { ChatSendScenarios.timeoutKeepsIntent() }
    @Test fun concurrentRequestsShareTransport() = runBlocking { ChatSendScenarios.concurrentRequestsShareTransport() }
    @Test fun accountSwitchDoesNotAcknowledgeOrReuse() = runBlocking { ChatSendScenarios.accountSwitchDoesNotAcknowledgeOrReuse() }
    @Test fun distinctJobsAndDraftsNeverShareIntent() = runBlocking { ChatSendScenarios.distinctJobsAndDraftsNeverShareIntent() }
    @Test fun cancellingWaiterDoesNotCancelWriter() = runBlocking { ChatSendScenarios.cancellingWaiterDoesNotCancelWriter() }
    @Test fun recreationReusesPersistedIntent() = runBlocking { ChatSendScenarios.recreationReusesPersistedIntent() }
    @Test fun persistenceFailureNeverStartsTransport() = runBlocking { ChatSendScenarios.persistenceFailureNeverStartsTransport() }
    @Test fun invalidCandidateNeverPersistsOrTransports() = runBlocking { ChatSendScenarios.invalidCandidateNeverPersistsOrTransports() }
    @Test fun recoveryReadsAreBoundToTheAuthenticatedConversation() = runBlocking { ChatSendScenarios.recoveryReadsAreBoundToTheAuthenticatedConversation() }
    @Test fun forgedRestoredIntentNeverStartsTransport() = runBlocking { ChatSendScenarios.forgedRestoredIntentNeverStartsTransport() }
    @Test fun cleanupFailureRemainsRecoverable() = runBlocking { ChatSendScenarios.cleanupFailureRemainsRecoverable() }

    @Test fun privateCachePurgeInvalidatesOlderFlights() = runBlocking { ChatSendScenarios.privateCachePurgeInvalidatesOlderFlights() }

    @Test fun draftAccessIsAccountBoundAndSerializedWithPurge() = runBlocking { ChatSendScenarios.draftAccessIsAccountBoundAndSerializedWithPurge() }
    @Test fun acknowledgementCannotRacePrivateCachePurge() = runBlocking { ChatSendScenarios.acknowledgementCannotRacePrivateCachePurge() }
}
