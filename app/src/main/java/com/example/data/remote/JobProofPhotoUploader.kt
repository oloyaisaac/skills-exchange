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

    sealed class UploadOutcome {
        data class Uploaded(val photo: UploadedPhoto) : UploadOutcome()
        data class Failed(val reason: String) : UploadOutcome()
    }

    private companion object {
        const val TAG = "JobProofPhotoUploader"
        const val SOURCE_UNAVAILABLE = "PHOTO_SOURCE_UNAVAILABLE"
        const val NOT_IMAGE = "PHOTO_NOT_AN_IMAGE"
        const val JOB_NOT_READY = "JOB_NOT_MIRRORED"
        const val NOT_PARTICIPANT = "NOT_JOB_PARTICIPANT"
        const val PATH_CONFLICT = "PHOTO_OBJECT_CONFLICT"
        const val UPLOAD_NOT_CONFIRMED = "PHOTO_UPLOAD_NOT_CONFIRMED"
    }

    suspend fun upload(jobId: String, photoUri: Uri, slot: String): String? =
        uploadDetailed(jobId, photoUri, slot)?.downloadUrl

    suspend fun uploadDetailed(jobId: String, photoUri: Uri, slot: String): UploadedPhoto? =
        (uploadInternal(jobId, photoUri, slot, stableObjectName = null) as? UploadOutcome.Uploaded)?.photo

    /** Uses a persisted object name and metadata to recover a successful-but-unacknowledged upload. */
    suspend fun uploadIdempotently(
        jobId: String,
        photoUri: Uri,
        slot: String,
        stableObjectName: String
    ): UploadOutcome = uploadInternal(jobId, photoUri, slot, stableObjectName)

    private suspend fun uploadInternal(
        jobId: String,
        photoUri: Uri,
        slot: String,
        stableObjectName: String?
    ): UploadOutcome {
        val uid = auth?.currentUser?.uid
        if (uid.isNullOrBlank() || jobId.isBlank() || slot !in ProofPhotoPaths.SLOTS) {
            return UploadOutcome.Failed(UPLOAD_NOT_CONFIRMED)
        }
        if (stableObjectName != null && !stableObjectName.matches(Regex("[A-Za-z0-9_-]{1,80}"))) {
            return UploadOutcome.Failed(PATH_CONFLICT)
        }
        val storageInstance = storage ?: return UploadOutcome.Failed(UPLOAD_NOT_CONFIRMED)

        // Participant check against the SERVER's copy of the job, never a client-supplied value.
        val jobDocument = try {
            firestore?.collection("jobs")?.document(jobId)?.get()?.await()
                ?: return UploadOutcome.Failed(UPLOAD_NOT_CONFIRMED)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d(TAG, "job document unreadable before upload")
            return UploadOutcome.Failed(UPLOAD_NOT_CONFIRMED)
        }
        if (!jobDocument.exists()) return UploadOutcome.Failed(JOB_NOT_READY)
        val data = jobDocument.data.orEmpty()
        val owner = (data["postedByUid"] as? String).orEmpty()
        val assignee = (data["assignedProviderUid"] as? String).orEmpty()
        if (uid != owner && uid != assignee) return UploadOutcome.Failed(NOT_PARTICIPANT)

        val contentType = resolver?.getType(photoUri) ?: ""
        if (!contentType.startsWith("image/")) return UploadOutcome.Failed(NOT_IMAGE)
        val bytes = BoundedImageRead.atMost(resolver, photoUri, maxBytes)
            ?: return UploadOutcome.Failed(SOURCE_UNAVAILABLE)
        val digest = java.security.MessageDigest.getInstance("SHA-256")
            .digest(bytes)
            .joinToString("") { byte -> "%02x".format(byte) }
        val objectName = stableObjectName ?: java.util.UUID.randomUUID().toString()
        val reference = storageInstance.reference
            .child(ProofPhotoPaths.prefixFor(jobId, slot) + "/" + objectName)

        suspend fun recoverExisting(): UploadOutcome? {
            if (stableObjectName == null) return null
            val metadata = try {
                reference.metadata.await()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                return null
            }
            val sameUpload = metadata.getCustomMetadata("jobPhotoUploadId") == stableObjectName &&
                metadata.getCustomMetadata("sha256") == digest && metadata.contentType == contentType
            if (!sameUpload) return UploadOutcome.Failed(PATH_CONFLICT)
            return try {
                UploadOutcome.Uploaded(
                    UploadedPhoto(reference.downloadUrl.await().toString(), reference.path)
                )
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                UploadOutcome.Failed(UPLOAD_NOT_CONFIRMED)
            }
        }

        // A retry can arrive after Storage accepted the immutable create but before Room recorded its
        // URL. Reuse it only if its private upload id, content hash and MIME type all match.
        val prior = recoverExisting()
        if (prior != null) return prior

        return try {
            val metadata = StorageMetadata.Builder()
                .setContentType(contentType)
                .apply {
                    if (stableObjectName != null) {
                        setCustomMetadata("jobPhotoUploadId", stableObjectName)
                        setCustomMetadata("sha256", digest)
                    }
                }
                .build()
            reference.putBytes(bytes, metadata).await()
            UploadOutcome.Uploaded(
                UploadedPhoto(reference.downloadUrl.await().toString(), reference.path)
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // The exception text is deliberately not logged: it may contain a private object path.
            Log.d(TAG, "upload failed: ${e.javaClass.simpleName}")
            // A concurrent attempt may have created the same stable object; recover only after its
            // immutable metadata matches this persisted photo. Never overwrite Storage objects.
            recoverExisting() ?: UploadOutcome.Failed(UPLOAD_NOT_CONFIRMED)
        }
    }

}
