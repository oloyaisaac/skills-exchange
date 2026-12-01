package com.example.data.remote

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * AUDIT-R39 (Photos and File Uploads): an evidence upload must either store a file it can point
 * at, or refuse. It must never hand the caller a path with nothing behind it.
 *
 * Three defects were found in the upload surface, and none of them could be seen from the screen
 * that triggers the upload:
 *
 *  1. `uploadQualificationEvidence`'s `VIDEO` branch **generated a storage path without uploading
 *     anything** — `"users/$userId/certificates/video_<millis>"` — and returned it as though the
 *     evidence had been filed. The qualification record then held a path pointing at no object:
 *     submitted-looking evidence that nobody can open.
 *  2. `QualificationEvidenceSheet` never passed `fileBytes`, so the `CERTIFICATE` branch — which
 *     requires it — always returned null. The picked image URI was held in state and then ignored,
 *     and the Submit button could never finish.
 *  3. `uploadGuarantorPhoto` was the only upload in `FirebaseService` with **no authentication
 *     check of its own**; every sibling checked a uid before touching Storage.
 *
 * These are static assertions over the source, like `FirestoreUsersReadPrivacyTest`: the JVM unit
 * task has no Firebase Storage and no device, so the behaviour itself is verified in CI. What they
 * pin is the contract — that the shape of the fix cannot silently regress.
 */
@RunWith(JUnit4::class)
class UploadEvidenceContractTest {

    private fun repoFile(relative: String): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(8) {
            val current = dir ?: error("$relative not found")
            val candidate = File(current, relative)
            if (candidate.exists()) return candidate
            dir = current.parentFile
        }
        throw AssertionError("$relative not found above ${System.getProperty("user.dir")}")
    }

    private val serviceSource: String by lazy {
        repoFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
    }

    private val sheetSource: String by lazy {
        repoFile("app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt").readText()
    }

    /** The body of a `suspend fun <name>(…) { … }` in FirebaseService, bounded by its own braces. */
    private fun functionBody(name: String): String {
        val start = serviceSource.indexOf("suspend fun $name(")
        assertTrue("$name not found in FirebaseService", start >= 0)
        var index = serviceSource.indexOf('{', start)
        var depth = 0
        while (index < serviceSource.length) {
            when (serviceSource[index]) {
                '{' -> depth += 1
                '}' -> {
                    depth -= 1
                    if (depth == 0) return serviceSource.substring(start, index + 1)
                }
            }
            index += 1
        }
        throw AssertionError("unbalanced braces in $name")
    }

    // ---------------------------------------------------------------- the fabricated path

    @Test
    fun `the video branch never returns a path it did not upload`() {
        // The defect was a `when` branch whose value was a string built from the uid and a
        // timestamp: a plausible-looking Storage path for an object that was never written.
        // A path may only be returned AFTER a putBytes/putFile for that same reference.
        val body = functionBody("uploadQualificationEvidence")
        val videoBranch = body.substringAfter("\"VIDEO\" ->", "")
            .substringBefore("else ->")
        assertFalse(
            "the VIDEO branch builds a storage path again; it uploads nothing, so the caller " +
                "would persist a path with no object behind it",
            videoBranch.contains("users/\$userId/certificates/video_")
        )
    }

    @Test
    fun `every returned storage path comes from a reference that was written`() {
        // The general shape of the same defect: a `ref.path` is only honest if the same `ref` was
        // just written. Any upload function that returns `.path` without a put call is lying.
        for (name in listOf("uploadKycDocument", "uploadQualificationEvidence", "uploadGuarantorPhoto")) {
            val body = functionBody(name)
            if (!body.contains(".path")) continue
            assertTrue(
                "$name returns a storage path but issues no put call",
                body.contains("putBytes") || body.contains("putFile")
            )
        }
    }

    // ---------------------------------------------------------------- the missing bytes

    @Test
    fun `the evidence sheet passes the picked certificate's bytes`() {
        // `fileBytes` was never supplied, and the CERTIFICATE branch requires it, so the whole
        // flow could not complete. The picked URI must be read, not merely remembered.
        // Both assertions name something only the FIX provides, so a revert is caught. A bare
        // `fileBytes =` would match the pre-fix call too: `fileBytes` was already a named
        // parameter there, simply never supplied.
        assertTrue(
            "QualificationEvidenceSheet no longer reads the picked image into `fileBytes`",
            sheetSource.contains("fileBytes = if (evidenceType == \"CERTIFICATE\")")
        )
        assertTrue(
            "the picked certificate URI is no longer opened, so nothing is ever uploaded",
            sheetSource.contains("openInputStream(uri)")
        )
    }

    // ---------------------------------------------------------------- the missing auth check

    @Test
    fun `no upload function touches storage without checking an authenticated uid`() {
        // Every upload in the class has to fail closed before it reaches Storage. One of them did
        // not, so an unauthenticated call produced an exception from the storage layer instead of
        // the `null` the caller is written to handle.
        for (name in listOf(
            "uploadKycDocument",
            "uploadQualificationEvidence",
            "uploadProfilePhoto",
            "uploadJobPostPhoto",
            "uploadGuarantorPhoto"
        )) {
            val body = functionBody(name)
            assertTrue(
                "$name does not check an authenticated uid before writing to Storage",
                body.contains("auth?.currentUser?.uid") || body.contains("currentUser == null")
            )
        }
    }

    @Test
    fun `every upload that derives its prefix from a uid binds the uid to it`() {
        // Checking that *someone* is signed in is not enough: if the Storage prefix is built from a
        // `userId`/`workerId` argument, that argument must be the caller's own uid, or an upload
        // helper trusts its caller for authorization. `uploadJobPostPhoto` is the one exception and
        // is deliberately absent: its prefix is `jobs/{jobId}/`, which `storage.rules` authorizes
        // by job participation, not by uid ownership.
        val uidScoped = mapOf(
            "uploadKycDocument" to "uid != userId",
            "uploadQualificationEvidence" to "uid != userId",
            "uploadProfilePhoto" to "uid != userId",
            "uploadGuarantorPhoto" to "uid != workerId"
        )
        for ((name, expected) in uidScoped) {
            assertTrue(
                "$name builds its prefix from a uid argument but does not require that the " +
                    "argument IS the caller's uid",
                functionBody(name).contains(expected)
            )
        }
    }
}
