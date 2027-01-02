package com.example.data.remote

/**
 * SEC-008 / AUDIT-C-PHOTO: the Storage paths a job's photographs may occupy.
 *
 * These live outside [FirebaseService] for two reasons. That class is one of the eleven over the
 * 800-line budget and the guard (`scripts/check_class_sizes.mjs`) refuses a registered file that
 * grows; more importantly, this is the contract between three things that must agree —
 * `storage.rules`, the uploader, and the job row that records what was filed.
 *
 * Separate slots are not cosmetic. `storage.rules` denies `update` anywhere under a job's folder, because
 * submitted proof must not be replaceable after the fact. If "before" and "after" shared a path, the
 * second upload would be an overwrite and be refused; distinct folders make each one a create.
 *
 * `initialPhotos` predates this and stays: jobs posted before the fix already point at objects under
 * it, and a path that existing documents reference is not ours to rename.
 */
object ProofPhotoPaths {

    /** Photos attached while posting the request. */
    const val INITIAL_PHOTOS = "initial_photos"

    /** The "before" ground-proof photograph, filed by the assigned worker. */
    const val BEFORE_PROOF = "before_proof"

    /** The "after" ground-proof photograph; the evidence a resident releases escrow against. */
    const val AFTER_PROOF = "after_proof"

    /** Every slot an upload may target. Anything else is refused before Storage is touched. */
    val SLOTS: Set<String> = setOf(INITIAL_PHOTOS, BEFORE_PROOF, AFTER_PROOF)

    /** The prefix a slot's objects live under for one job. */
    fun prefixFor(jobId: String, slot: String): String = "jobs/$jobId/$slot"
}
