package com.example.data.repository

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class JobPostingSystemMessageTest {

    @Test
    fun `server acknowledgement is not described as dispatch or worker delivery`() {
        val message = JobPostingSystemMessage.forMirrorState(serverAcknowledged = true, outboxStatus = null)

        assertTrue(message.contains("server acknowledged the current job record", ignoreCase = true))
        assertTrue(message.contains("worker notification", ignoreCase = true))
        assertTrue(message.contains("worker receipt", ignoreCase = true))
        assertTrue(message.contains("not confirmed", ignoreCase = true))
        assertFalse(message.contains("broadcasted", ignoreCase = true))
        assertFalse(message.contains("delivered", ignoreCase = true))
    }

    @Test
    fun `pending outbox is described as a local save and queued sync not server acceptance`() {
        val message = JobPostingSystemMessage.forMirrorState(serverAcknowledged = false, outboxStatus = "PENDING")

        assertTrue(message.contains("saved on this device", ignoreCase = true))
        assertTrue(message.contains("server acknowledgement is not confirmed", ignoreCase = true))
        assertTrue(message.contains("sync retry is queued", ignoreCase = true))
        assertTrue(message.contains("worker notification and worker receipt are not confirmed", ignoreCase = true))
    }

    @Test
    fun `dead-lettered outbox is not called queued or accepted`() {
        val message = JobPostingSystemMessage.forMirrorState(serverAcknowledged = false, outboxStatus = "FAILED")

        assertTrue(message.contains("saved on this device", ignoreCase = true))
        assertTrue(message.contains("server acknowledgement is not confirmed", ignoreCase = true))
        assertTrue(message.contains("sync retries need attention", ignoreCase = true))
        assertFalse(message.contains("retry is queued", ignoreCase = true))
        assertFalse(message.contains("server acknowledged", ignoreCase = true))
    }

    @Test
    fun `job creation uses the acknowledged mirror and durable outbox state for its local system entry`() {
        val root = findRepositoryRoot()
        val repository = File(root, "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt").readText()
        val addJob = repository.substringAfter("suspend fun addJobPost(")
            .substringBefore("suspend fun updateJobStatus(")

        assertTrue(addJob.contains("var serverAcknowledged = syncJobWithRetry(job)"))
        assertTrue(addJob.contains("val mirrorRetryStatus = db.pendingActionDao()"))
        assertTrue(addJob.contains("JobPostingSystemMessage.forMirrorState(serverAcknowledged, mirrorRetryStatus)"))
        assertFalse(addJob.contains("broadcasted to verified local"))
    }

    @Test
    fun `chat drawer displays the stored system message instead of only a generic label`() {
        val root = findRepositoryRoot()
        val drawer = File(root, "app/src/main/java/com/example/ui/components/ChatDrawer.kt").readText()
        val systemMessageBranch = drawer.substringAfter("if (msg.isSystemNotification) {")
            .substringBefore("} else {")

        assertTrue(systemMessageBranch.contains("text = maskPhoneNumbersInChat(msg.message)"))
        assertTrue(systemMessageBranch.contains("stringResource(R.string.chatdrawer_msg_message)"))
    }

    @Test
    fun `matching copy explains the owner consent control without claiming worker delivery`() {
        val root = findRepositoryRoot()
        val english = File(root, "app/src/main/res/values/strings.xml").readText()
        val swahili = File(root, "app/src/main/res/values-sw/strings.xml").readText()

        assertTrue(english.contains("Server matching is enabled for this job"))
        assertTrue(english.contains("A worker notification or receipt is not confirmed"))
        assertTrue(english.contains("Only the owner of an open, unassigned job can enable matching"))
        assertTrue(english.contains("Allow worker matching"))
        assertTrue(english.contains("Stop worker matching"))
        assertTrue(english.contains("We could not confirm whether your choice was recorded"))
        assertFalse(english.contains("Turn on matching to have workers near you contacted"))
        assertTrue(swahili.contains("Seva imewezesha ulinganishaji wa kazi hii"))
        assertTrue(swahili.contains("Mmiliki pekee wa kazi iliyo wazi"))
        assertTrue(swahili.contains("Ruhusu ulinganishaji wa wafanyakazi"))
    }

    private fun findRepositoryRoot(): File {
        var directory: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (directory != null) {
            if (File(directory, "app/src/main/res/values/strings.xml").isFile) return directory
            directory = directory.parentFile
        }
        throw AssertionError("Could not locate the repository root from ${System.getProperty("user.dir")}")
    }
}
