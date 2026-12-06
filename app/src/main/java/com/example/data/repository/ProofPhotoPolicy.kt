package com.example.data.repository

import com.example.data.remote.ProofPhotoPaths
import com.example.util.JobStatusVocabulary

/**
 * SEC-008 / AUDIT-C-PHOTO: the rules for filing a job's ground-proof photographs.
 *
 * Extracted from `SkillsExchangeRepository` (one of the eleven classes over the 800-line budget the
 * size guard tracks) so the decision this story is about can be read, and tested, on its own.
 *
 * The decision is small and deliberately strict. A "before"/"after" photograph is the evidence a
 * resident is shown when deciding whether to release escrow, and the app previously produced that
 * evidence out of thin air: the sheet displayed a drawable bundled in the APK when the job had no
 * photo, and tapping the "after" card recorded the literal `img_after_repair` as an uploaded URL.
 * A URL may now exist only because Storage issued one, which is what [accepts] gates.
 */
object ProofPhotoPolicy {

    /** Which ground-proof slot a filed photo belongs to. */
    enum class Slot(val storageSlot: String) {
        BEFORE(ProofPhotoPaths.BEFORE_PROOF),
        AFTER(ProofPhotoPaths.AFTER_PROOF)
    }

    /**
     * The job states in which work proof may be filed.
     *
     * Ground proof describes work. Filing it on a `REQUESTED` job would let a provider attach an
     * "after" photograph to work nobody hired them for, and on a finished job it would rewrite the
     * evidence a dispute was already judged on.
     */
    private val STATES_WHERE_PROOF_CAN_BE_FILED = setOf("IN_PROGRESS", "COMPLETED")

    /**
     * True when a proof photo may be filed against a job whose stored status is [storedStatus].
     *
     * The status is read through [JobStatusVocabulary] rather than compared as text: this app speaks
     * three status vocabularies (display labels, the `JobStatus` enum, and the Firestore words), and a
     * direct string comparison against any one of them refuses the other two. A status the vocabulary
     * does not recognise is refused — an unknown state is not evidence that the worker is on the job.
     */
    fun accepts(storedStatus: String?): Boolean {
        val canonical = JobStatusVocabulary.canonical(storedStatus) ?: return false
        return canonical.value in STATES_WHERE_PROOF_CAN_BE_FILED
    }
}
