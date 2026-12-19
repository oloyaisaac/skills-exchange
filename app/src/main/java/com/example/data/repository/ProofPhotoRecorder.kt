package com.example.data.repository

import android.net.Uri
import com.example.data.db.AppDatabase
import com.example.data.remote.FirebaseService
import com.example.data.remote.ProofPhotoPaths
import kotlinx.coroutines.CancellationException

/**
 * SEC-008 / AUDIT-C-PHOTO: files a job's before/after proof photograph and records where it lives.
 *
 * Split out of `SkillsExchangeRepository` (one of the eleven classes over the 800-line budget, and a
 * registered entry in `scripts/check_class_sizes.mjs`) because this is the one piece of that class
 * that decides whether evidence exists. It is short enough to read in full, which is the point: the
 * defect it replaces was invisible inside a 3,800-line file.
 *
 * The ordering rule, stated once:
 *
 *  1. refuse unless the job is in a state where proof can be filed ([ProofPhotoPolicy.accepts]);
 *  2. upload, and refuse the whole operation if Storage returned nothing;
 *  3. only then write the URL to the job row, and mirror the row best-effort.
 *
 * A tap can never produce a URL. That was the actual bug: `EscrowAndProofSheet` assigned the literal
 * `"img_after_repair"` to the row and reported it as an upload, so a resident releasing escrow was
 * looking at proof no camera and no bucket had anything to do with.
 */
class ProofPhotoRecorder(
    db: AppDatabase,
    private val firebaseService: FirebaseService,
    private val mirror: suspend (jobId: String) -> Unit
) {
    /**
     * Bound from the database rather than added as an `AppDatabase` accessor: that class is already
     * one of the eleven over the 800-line budget, and the size guard refuses a registered file that
     * grows. `JobProofPhotoDao` targets the same `job_posts` entity, so no schema change is involved.
     */
    private val jobPostDao = db.jobPostDao()
    private val proofPhotoDao = db.jobProofPhotoDao()

    /**
     * Uploads the photos attached while posting a request, and returns the URLs Storage issued.
     *
     * Only valid AFTER the job document has been mirrored: `storage.rules` authorizes
     * the job folder by reading that document, and the previous code uploaded before it existed,
     * so every attachment was refused and silently dropped. Empty list means "none were filed" —
     * the caller must not treat that as an error, because a photo is not worth failing a request.
     *
     * No status gate here: the job was just created, so `ProofPhotoPolicy` has nothing to say yet,
     * and the caller has already checked that the mirror landed.
     */
    suspend fun fileInitialPhotos(jobId: String, photoUris: List<Uri>): List<String> {
        if (photoUris.isEmpty()) return emptyList()
        val urls = mutableListOf<String>()
        for (photoUri in photoUris) {
            val url = try {
                firebaseService.uploadJobPostPhoto(jobId, photoUri, ProofPhotoPaths.INITIAL_PHOTOS)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                null
            }
            if (url != null) urls.add(url)
        }
        if (urls.isEmpty()) return urls
        proofPhotoDao.attachPhotoUrls(jobId, urls)
        // Mirror AFTER attaching, so the server's `photos` list matches the local row.
        //
        // Without this the two diverge silently: the row has the URLs and the document still has the
        // empty list it was created with. The next mirror then carries a `photos` CHANGE alongside
        // whatever it was actually for, and `firestore.rules` Case 3b accepts a proof write only if
        // `photos` is absent from it -- so filing ground proof on that job would be denied and the
        // evidence lost, which is the exact failure this class exists to prevent. The write lands in
        // Case 3c (job still open, only `photos` changed).
        mirror(jobId)
        return urls
    }

    /**
     * Files [photoUri] into [slot] for [jobId].
     *
     * Returns the URL now stored on the job, or null when nothing was filed — never a placeholder.
     * Null covers: an unknown job, a job whose state does not accept proof, and any refusal from
     * [FirebaseService.uploadJobPostPhoto] (not signed in, not a participant, not an image, too
     * large, Storage unavailable, upload failed).
     */
    suspend fun file(jobId: String, slot: ProofPhotoPolicy.Slot, photoUri: Uri): String? {
        if (jobId.isBlank()) return null
        val job = jobPostDao.getJobById(jobId) ?: return null
        if (!ProofPhotoPolicy.accepts(job.status)) return null
        // Requirement 39: upload AND record on the server, as one act.
        //
        // The previous version uploaded and wrote the URL into the local Room row only, mirroring it
        // best-effort. That produced a photograph the resident could see and the server had never heard
        // of -- so `releaseEscrowToWorker` had no evidence to gate on, and the "proof" a resident released
        // money against was a row the client had written about itself.
        val url = try {
            firebaseService.uploadCompletionEvidence(jobId, photoUri, slot.storageSlot)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            null
        } ?: return null
        when (slot) {
            ProofPhotoPolicy.Slot.BEFORE -> proofPhotoDao.setBeforeProof(jobId, url)
            ProofPhotoPolicy.Slot.AFTER -> proofPhotoDao.setAfterProof(jobId, url)
        }
        mirror(jobId)
        return url
    }
}
