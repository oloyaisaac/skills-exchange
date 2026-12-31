package com.example.data

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * N6 / PAY-004 audit: no repository method may grant a worker privilege locally.
 *
 * The privilege fields `workerKycStatus`, `isWorkerActivated` and `trainingCompleted` decide whether a
 * worker sees the paid dashboard. N6 established that all three are server-owned: the admin callables
 * write `worker_kyc/{uid}.status` and `providers/{uid}.isActivated`, and the client reads them back
 * through `FirebaseService.fetchWorkerPrivileges` (read-only, server-fresh, fail-closed; non-approval or unread results clear cached grants).
 * `firestore.rules` denies any client write to the same fields via `touchesPrivilegedUserFields`.
 *
 * That leaves one hole the rules cannot close: a *local* write. The repository had four such methods —
 * `updateWorkerKycStatus`, `updateWorkerActivation`, `updateTrainingStatus` and
 * `approveMaterialAdvance` — each a plain `suspend fun` on the repository, each writing a grant into
 * Room with no authorization and no server call. All four had zero callers, which is precisely why they
 * survived review: a dead function raises no test failure and no compile error, and the next feature
 * that wanted to "just set" activation had a one-line path to doing it on the device.
 *
 * This test reads the source rather than the behaviour, because the defect is the *existence* of the
 * writer, not what any current caller does with it. It fails if a local grant writer is reintroduced.
 */
@RunWith(JUnit4::class)
class NoLocalPrivilegeGrantTest {

    private fun repositorySource(): String {
        // The unit-test working directory is the module root (app/), so resolve from there and fall
        // back to the repo root for IDE runs.
        val candidates = listOf(
            File("src/main/java/com/example/data/repository/SkillsExchangeRepository.kt"),
            File("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt")
        )
        val file = candidates.firstOrNull { it.exists() }
        assertTrue(
            "could not locate SkillsExchangeRepository.kt from ${File(".").absolutePath}",
            file != null
        )
        return file!!.readText()
    }

    @Test
    fun `KYC approval and activation have no unconditional local writer`() {
        val source = repositorySource()
        val live = source.lines()
            .filterNot { it.trimStart().startsWith("//") || it.trimStart().startsWith("*") }

        // KYC approval: no writer at all. It is granted only by `reviewWorkerApplication` writing
        // worker_kyc/{uid}.status, and read back through fetchWorkerPrivileges.
        assertTrue(
            "a local KYC writer reappeared. KYC approval is server-owned (N6).",
            live.none { it.contains("userProfileDao().updateWorkerKycStatus") }
        )

        // Activation: ZERO writers, since the pass that removed `activateWorker`.
        //
        // This assertion used to require exactly one gated writer, and its own comment said so: a
        // local flip was tolerated as long as it refused a worker whose KYC was not APPROVED. That
        // was the wrong shape. The gate read LOCAL KYC and training rows, so the security property
        // depended on two Room tables being honest -- and the grant it produced was local-only: the
        // rules refuse the same fields on `users/{uid}`, so a worker who passed the gate saw an
        // "Activated" dashboard over an account the server still treated as unprivileged. Every
        // privileged action after that is refused, and nothing on screen says why.
        //
        // The real grant is `setWorkerActivationStatus`, an admin callable, read back through
        // `fetchWorkerPrivileges`. There is no correct client-side writer, gated or otherwise.
        val writerLines = live.filter { it.contains("userProfileDao().updateWorkerActivation(") }
        assertEquals(
            "no repository code may write an activation grant locally, found ${writerLines.size}: " +
                "$writerLines. Activation is granted by setWorkerActivationStatus and read back with " +
                "fetchWorkerPrivileges; a local writer produces an \"Activated\" screen over an " +
                "account the server has not activated.",
            0,
            writerLines.size
        )
        assertTrue(
            "activateWorker must stay deleted: any caller would be a local privilege grant.",
            source.indexOf("suspend fun activateWorker(") < 0
        )
    }

    @Test
    fun `training profile fact is only cached after a current server observation`() {
        // FULL-038: local study taps only request operator verification; they cannot certify training.
        val source = repositorySource()
        val writerCall = "userProfileDao().updateTrainingStatus("
        val callLines = source.lines().filter {
            it.contains(writerCall) && !it.trimStart().startsWith("//") && !it.trimStart().startsWith("*")
        }
        assertEquals(
            "expected exactly one server-projection writer of training completion, found ${callLines.size}: $callLines",
            1,
            callLines.size
        )

        val refresh = source.substringAfter("suspend fun refreshMyWorkerTrainingState(")
            .substringBefore("suspend fun requestMyWorkerTrainingReview(")
        assertTrue(refresh.contains("fetchMyWorkerTrainingState()"))
        assertTrue(refresh.contains("firebaseService.getCurrentUser()?.uid != userId"))
        assertTrue(refresh.contains("!isCurrent()"))
        val request = source.substringAfter("suspend fun requestMyWorkerTrainingReview(")
            .substringBefore("private suspend fun applyServerTrainingState(")
        assertTrue(request.contains("firebaseService.requestMyWorkerTrainingReview()"))
        assertTrue(request.contains("firebaseService.getCurrentUser()?.uid != userId"))
        assertTrue(request.contains("!isCurrent()"))
        assertTrue(!request.contains("workerTrainingDao().completeTraining"))
        assertTrue(!request.contains("completedModulesCsv"))
        val projection = source.substringAfter("private suspend fun applyServerTrainingState(")
            .substringBefore("companion object")
        assertTrue(projection.contains("state.status == WorkerTrainingStatus.COMPLETED"))
        assertTrue(projection.indexOf("if (firebaseService.getCurrentUser()?.uid != userId || !isCurrent())") <
            projection.indexOf(writerCall))
        assertTrue(!projection.contains("workerTrainingDao().completeTraining"))
    }

    @Test
    fun `the removed local writers stay removed`() {
        val source = repositorySource()
        for (name in listOf(
            "suspend fun updateWorkerKycStatus",
            "suspend fun updateWorkerActivation",
            "suspend fun updateTrainingStatus",
            "suspend fun approveMaterialAdvance"
        )) {
            assertTrue(
                "$name was reintroduced. Each of these granted a privilege (or marked money as sent) " +
                    "locally with no server call.",
                !source.contains(name)
            )
        }
    }
}
