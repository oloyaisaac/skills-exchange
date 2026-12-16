package com.example.data.remote

import android.content.ContentResolver
import android.net.Uri
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageMetadata
import kotlinx.coroutines.tasks.await

/**
 * SEC-008 / AUDIT-C-PHOTO: uploads one job photograph and returns the URL Storage issued for it.
 *
 * This is where the "no fabricated evidence" rule is enforced, which is why it is its own class
 * rather than another method on `FirebaseService` (already one of the eleven files over the 800-line
 * budget). The client's previous behaviour was to *invent* a URL — a tap assigned the drawable name
 * `img_after_repair` and recorded it as proof of a repair — so the contract here is deliberately
 * narrow: a URL is returned only after `putBytes` and `downloadUrl` both succeeded for that exact
 * reference. Every other outcome is null.
 *
 * ## Why the participation check is here, before Storage
 *
 * `storage.rules` is the authorizer: it reads `jobs/{jobId}` and permits the job's owner or its
 * assigned provider. That rule cannot be replaced by this check, and this check is not a
 * substitute — it exists because a Storage denial surfaces as `storage/unauthorized` with no field
 * and no reason, so a worker whose job document had not replicated saw "upload failed" with
 * nothing to act on. It also keeps a stranger's attempt from ever reaching the bucket.
 *
 * ## Slots
 *
 * `storage.rules` denies `update` anywhere under a job's folder, because submitted proof must not be
 * replaceable after the fact. Before and after proof therefore occupy separate folders
 * ([ProofPhotoPaths]); sharing one would make the second upload an overwrite and be refused.
 */
class JobProofPhotoUploader(
    private val storage: FirebaseStorage?,
    private val firestore: FirebaseFirestore?,
    private val auth: FirebaseAuth?,
    private val resolver: ContentResolver?,
    private val maxBytes: Int
) {

    /**
     * Files [photoUri] under `jobs/{jobId}/{slot}/…`.
     *
     * Returns null — never a made-up path — when: nobody is signed in, the job id is blank, the slot
     * is not one of [ProofPhotoPaths.SLOTS], the job document is unreadable or missing, the caller is
     * neither the owner nor the assigned provider, the file is not an image, it exceeds [maxBytes],
     * Storage is unavailable, or either the upload or the URL fetch fails.
     */
    /**
     * Requirement 39: both facts about an upload, because they answer different questions.
     *
     * `downloadUrl` is what the app shows. `objectPath` is what the SERVER records as evidence: a URL
     * cannot tell the server which folder the file is in, so it cannot prove the photo belongs to this job
     * and this slot. Returning only the URL (as this method used to) made server-side evidence impossible.
     */
    data class UploadedPhoto(val downloadUrl: String, val objectPath: String)

    suspend fun upload(jobId: String, photoUri: Uri, slot: String): String? =
        uploadDetailed(jobId, photoUri, slot)?.downloadUrl

    suspend fun uploadDetailed(jobId: String, photoUri: Uri, slot: String): UploadedPhoto? {
        val uid = auth?.currentUser?.uid
        if (uid == null || uid.isBlank()) return null
        if (jobId.isBlank()) return null
        if (slot !in ProofPhotoPaths.SLOTS) return null
        val storageInstance = storage ?: return null

        // Participant check against the SERVER's copy of the job, never a client-supplied value.
        val jobDocument = try {
            firestore?.collection("jobs")?.document(jobId)?.get()?.await() ?: return null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d(TAG, "job document unreadable before upload")
            return null
        }
        if (!jobDocument.exists()) return null
        val data = jobDocument.data.orEmpty()
        val owner = (data["postedByUid"] as? String).orEmpty()
        val assignee = (data["assignedProviderUid"] as? String).orEmpty()
        if (uid != owner && uid != assignee) return null

        val contentType = resolver?.getType(photoUri) ?: ""
        if (!contentType.startsWith("image/")) return null

        val bytes = BoundedImageRead.atMost(resolver, photoUri, maxBytes) ?: return null

        val photoId = java.util.UUID.randomUUID().toString()
        return try {
            val reference = storageInstance.reference
                .child(ProofPhotoPaths.prefixFor(jobId, slot) + "/" + photoId)
            // SEC-003, the same defect as FirebaseService's four uploads: `jobs/{jobId}` requires
            // `request.resource.contentType.matches('image/.*')`, and `putBytes` without metadata
            // sends `application/octet-stream`. Ground proof photos would have been refused by the
            // rule that exists to protect them -- on the doorstep, at the moment a job completes.
            // The bytes are already checked to be an image above; this declares it.
            val contentType = resolver?.getType(photoUri) ?: ""
            reference.putBytes(
                bytes,
                StorageMetadata.Builder().setContentType(contentType).build()
            ).await()
            // `reference.path` is `jobs/{jobId}/{slot}/{uuid}` -- the same value `belongsToJobSlot` checks
            // on the server. Reading it from the reference rather than rebuilding it means the two cannot
            // drift apart.
            UploadedPhoto(downloadUrl = reference.downloadUrl.await().toString(), objectPath = reference.path)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // The exception text is deliberately not logged: a Storage failure message can carry the
            // bucket and path, and this is a private prefix.
            Log.d(TAG, "upload failed: ${e.javaClass.simpleName}")
            null
        }
    }

    private companion object {
        const val TAG = "JobProofPhotoUploader"
    }
}
