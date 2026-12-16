package com.example.data.remote

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * SEC-008 / AUDIT-C-PHOTO: "before" and "after" proof photographs are the evidence a resident is
 * shown when deciding whether to release escrow, so the app must never present a bundled stock photo
 * as the proof of THIS job, and must never record one as if it were an upload.
 *
 * The defect, measured rather than assumed:
 *
 *  1. `EscrowAndProofSheet` bound the "before" photo to `job.beforePhotoUrl ?: "img_before_leak"`.
 *     A brand-new job has no proof photo, so the expression ALWAYS fell through to the name of a
 *     drawable bundled in the APK — a stock picture of a leaking pipe. Every job, for every
 *     resident, displayed that same picture labelled `BEFORE JOB`. The sheet's own text says this
 *     section exists so the resident can release money against the work; a fabricated picture is
 *     the one thing it must not contain.
 *  2. The "after" card had no picker at all. Tapping it set the literal string
 *     `"img_after_repair"` and reported it to the caller as an uploaded URL, so the local job row
 *     recorded proof that no camera, gallery or Storage bucket was ever involved in.
 *
 * These are static assertions over the source. The JVM unit task has no device, no camera and no
 * Firebase Storage, so the rendering itself is verified in CI; what is pinned here is the shape the
 * fix must keep, in both directions: no placeholder may stand in for evidence, and no literal may be
 * written where a URL belongs.
 */
@RunWith(JUnit4::class)
class ProofPhotoAuthenticityContractTest {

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

    /** The proof section, now its own file; the sheet renders it and is read by the caller shape. */
    private val sheetSource: String by lazy {
        repoFile("app/src/main/java/com/example/ui/components/ProofPhotoSection.kt").readText()
    }

    /** The file with its comments removed, so prose that *describes* the defect cannot satisfy a check. */
    private val sheetCode: String by lazy { stripComments(sheetSource) }

    private fun stripComments(source: String): String = source
        .replace(Regex("/\\*[\\s\\S]*?\\*/"), "")
        .replace(Regex("//[^\\n]*"), "")

    /**
     * Every literal that names a bundled drawable. A drawable is decoration the APK ships; proof has
     * to come from the job, so no drawable name may appear anywhere in this sheet.
     */
    @Test
    fun `no bundled drawable is used as evidence in the escrow sheet`() {
        val drawableLiterals = Regex("\"(img_[A-Za-z0-9_]+)\"").findAll(sheetCode).map { it.groupValues[1] }.toSet()
        assertEquals(
            "EscrowAndProofSheet names bundled drawables as if they were this job's photos: " +
                "$drawableLiterals. A stock picture is not evidence of a repair.",
            emptySet<String>(),
            drawableLiterals
        )
        assertTrue(
            "EscrowAndProofSheet resolves a bundled drawable with painterResource; proof photos are " +
                "remote URLs and must be loaded from the job, so an absent photo renders as absent",
            !sheetCode.contains("painterResource")
        )
    }

    @Test
    fun `an absent proof photo reads as absent and never as a fallback image`() {
        // The precise shape of the defect: `?: "img_..."` meant "no URL yet" was answered with a
        // picture, so "we have no proof" and "here is the proof" rendered identically.
        assertTrue(
            "the \"before\" photo still has a fallback literal (the `?:` that answered \"no photo\" " +
                "with a bundled image); a job without proof must show that it has none",
            !Regex("beforePhotoUrl\\s*\\?:\\s*\"").containsMatchIn(sheetCode)
        )
    }

    @Test
    fun `the after photo is never assigned a literal in place of an upload`() {
        // `afterPhoto = "img_after_repair"` and `onUpdatePhotos(beforePhoto, "img_after_repair")`
        // recorded evidence that was never captured. Any assignment or callback carrying a quoted
        // string here is the same defect in a new spelling.
        val literalProof = Regex("(afterPhoto\\s*=\\s*\"|onUpdatePhotos\\s*\\([^)]*\")").find(sheetCode)
        assertTrue(
            "the proof-photo state is assigned a string literal (${literalProof?.value}); proof " +
                "photos must come from a captured/picked file, never from a literal",
            literalProof == null
        )
    }

    @Test
    fun `posting photos are mirrored after they are attached, not before`() {
        // The trap this closes is silent and client-side, so no emulator test can reach it.
        //
        // `fileInitialPhotos` recorded the URLs Storage returned into the local row and stopped
        // there, leaving the job document holding the empty list it was created with. Nothing looked
        // wrong until the same job's ground proof was filed: every mirror sends the whole job map, so
        // that write carried a `photos` change too — and `firestore.rules` Case 3b accepts a proof
        // write only when `photos` is NOT among the changed keys. The proof was therefore denied, on a
        // job that had been posted with photos, and the upload that had already succeeded was dropped.
        //
        // The assertion is on ORDER, because either call alone looks correct.
        val recorder = stripComments(
            repoFile("app/src/main/java/com/example/data/repository/ProofPhotoRecorder.kt").readText()
        )
        val attachAt = recorder.indexOf("attachPhotoUrls(")
        assertTrue("fileInitialPhotos no longer attaches the uploaded URLs", attachAt >= 0)
        val mirrorAt = recorder.indexOf("mirror(jobId)", attachAt)
        assertTrue(
            "posting photos are attached locally but never mirrored, so the document keeps an empty " +
                "photos list and the next ground-proof write is denied with a photos change on it",
            mirrorAt > attachAt
        )
    }

    @Test
    fun `the picker is offered only to the worker who can capture the proof`() {
        // Ground proof belongs to the assigned provider: `storage.rules` scopes writes in a job's
        // folder to its participants. The section takes `canAttach` as a parameter and renders the
        // controls only when it is true; the SHEET is what resolves that flag from the viewer's
        // identity. Both halves are asserted, because a section that ignored its flag and a caller
        // that passed `true` would each open the control on their own.
        assertTrue(
            "the proof section renders its attach controls without consulting canAttach",
            sheetCode.contains("if (canAttach)")
        )
        val escrowSheet = stripComments(
            repoFile("app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt").readText()
        )
        assertTrue(
            "the escrow sheet passes canAttach to the proof section without checking that the " +
                "viewer is the assigned worker, so a resident is offered an upload the server denies",
            Regex("canAttach\\s*=\\s*canClaimWorkProgress").containsMatchIn(escrowSheet)
        )
    }
}
