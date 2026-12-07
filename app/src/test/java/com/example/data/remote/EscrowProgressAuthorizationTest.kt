package com.example.data.remote

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * AUDIT-R39: the resident could claim the worker's progress.
 *
 * `EscrowAndProofSheet` renders entirely from `job.escrowStatus` and takes no role parameter — both
 * parties see the same "Begin Labor" and "Submit proof" buttons, because the sheet does not know who
 * is looking. `updateEscrowStatus` wrote whatever it was given to the local database before any
 * check; the write immediately below it in the same function has always resolved the actor and
 * refused a non-owner, and this one had no actor check at all.
 *
 * So the job owner could record `WORK_IN_PROGRESS` (the worker has started) and `PROOF_SUBMITTED`
 * (the worker submitted completion evidence) on the worker's behalf, with no evidence captured.
 * Locally that puts an unearned "proof submitted" badge on the job.
 *
 * `firestore.rules` is already correct — `escrowTransitionAllowed()` allows those two states only
 * for the assigned worker — so the client write was denied at the server and swallowed. That makes
 * this a local/server divergence rather than a data breach, which is exactly the shape this
 * codebase has fixed repeatedly.
 */
class EscrowProgressAuthorizationTest {

    private fun repoRoot(): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            if (File(dir, "settings.gradle.kts").exists()) return dir
            dir = dir.parentFile
        }
        throw AssertionError("could not find the repository root from ${System.getProperty("user.dir")}")
    }

    private fun source(relative: String): String {
        val file = File(repoRoot(), relative)
        if (!file.exists()) throw AssertionError("could not locate $relative")
        return file.readText()
    }

    private val repository = source(
        "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt"
    )
    private val rules = source("firestore.rules")
    private val sheet = source(
        "app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt"
    )

    private fun functionBody(source: String, signatureFragment: String): String {
        val start = source.indexOf(signatureFragment)
        require(start >= 0) { "could not find $signatureFragment" }
        val open = source.indexOf('{', start)
        require(open >= 0) { "no body for $signatureFragment" }
        var depth = 0
        var index = open
        while (index < source.length) {
            when (source[index]) {
                '{' -> depth += 1
                '}' -> {
                    depth -= 1
                    if (depth == 0) return source.substring(open, index + 1)
                }
            }
            index += 1
        }
        throw AssertionError("unbalanced braces in $signatureFragment")
    }

    @Test
    fun `worker-progress states are gated on the assigned worker`() {
        val body = functionBody(repository, "suspend fun updateEscrowStatus(")
        // The two states the rules reserve for the assignee.
        assertTrue(
            "WORK_IN_PROGRESS must be refused to anyone but the assigned worker",
            body.contains("\"WORK_IN_PROGRESS\"")
        )
        assertTrue(
            "PROOF_SUBMITTED must be refused to anyone but the assigned worker",
            body.contains("\"PROOF_SUBMITTED\"")
        )
        // The gate must compare the resolved actor against the assigned worker, not merely check
        // that somebody is signed in.
        assertTrue(
            "the gate must resolve the actor uid",
            body.contains("resolveAuthoritativeUid(")
        )
        assertTrue(
            "the gate must compare against the assigned worker's uid",
            body.contains("actorUid != workerUid")
        )
    }

    @Test
    fun `the client gate still mirrors the server rule`() {
        // If the rule ever widens, the client gate becomes the narrower one and the divergence
        // reverses. Pin the two states the rule names for the assignee.
        val rule = functionBody(rules, "function escrowTransitionAllowed()")
        assertTrue(
            "the server must still reserve WORK_IN_PROGRESS for the assignee",
            rule.contains("'WORK_IN_PROGRESS'")
        )
        assertTrue(
            "the server must still reserve PROOF_SUBMITTED for the assignee",
            rule.contains("'PROOF_SUBMITTED'")
        )
        assertTrue(
            "the server gate must name the assigned worker",
            rule.contains("assignedProviderUid") && rule.contains("assignedProviderId")
        )
    }

    @Test
    fun `the sheet has no role gate, which is why the repository must have one`() {
        // This is the premise of the fix, asserted rather than assumed: if the sheet ever gains a
        // role parameter, this test fails and the repository gate should be re-examined as defence
        // in depth rather than the only check.
        val signature = sheet.substring(
            sheet.indexOf("fun EscrowAndProofSheet("),
            sheet.indexOf(')', sheet.indexOf("fun EscrowAndProofSheet("))
        )
        assertFalse(
            "EscrowAndProofSheet now takes a role/worker parameter — re-check where authorization lives",
            signature.contains("isWorker") || signature.contains("viewerRole") || signature.contains("role:")
        )
    }
}
