package com.example.ui.viewmodel

import android.net.Uri
import android.util.Log
import com.example.data.repository.ProofPhotoPolicy
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * SEC-008 / AUDIT-C-PHOTO: the in-flight and failure state of a job's ground-proof photo upload.
 *
 * Split out of `SkillsExchangeViewModel` (one of the eleven classes over the 800-line budget) for the
 * same reason the defect was hard to see there: what the escrow sheet must render — "uploading", "the
 * upload was refused", "there is no photo" — is a small, closed state machine, and it lived in 4,000
 * lines of unrelated work.
 *
 * The rule this enforces is the one the old code broke: a failed upload is VISIBLE. The sheet used to
 * assign the literal `"img_after_repair"` to the job row and report success, so "Storage refused
 * this" and "here is the proof" were the same screen. [error] is set whenever the caller gets no URL
 * back, and [isUploading] covers the whole round trip so the controls cannot be double-tapped.
 */
class ProofPhotoUploads(
    private val repository: SkillsExchangeRepository,
    private val scope: CoroutineScope,
    /**
     * Called after the attempt, so the sheet re-reads the job row.
     *
     * `suspend` because the caller's refresh reads a `Flow` (`repository.jobs.first()`), which cannot
     * be done from a plain lambda. It runs inside the same coroutine as the upload, not beside it.
     */
    private val onFiled: suspend (jobId: String) -> Unit = {}
) {

    private val _isUploading = MutableStateFlow(false)
    val isUploading: StateFlow<Boolean> = _isUploading.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    /** Clears a previous refusal, so the next attempt starts from a clean sheet. */
    fun clearError() {
        _error.value = null
    }

    /**
     * Files one photograph. A second call while one is in flight is ignored — the sheet disables the
     * control, and this is the boundary behind it.
     */
    fun file(jobId: String, slot: ProofPhotoPolicy.Slot, photoUri: Uri) {
        if (_isUploading.value) return
        scope.launch {
            _isUploading.value = true
            _error.value = null
            val url = try {
                repository.attachProofPhoto(jobId, slot, photoUri)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                Log.d(TAG, "proof upload failed: ${e.javaClass.simpleName}")
                null
            }
            _isUploading.value = false
            if (url == null) _error.value = UPLOAD_REFUSED_NO_DETAIL
            onFiled(jobId)
        }
    }

    private companion object {
        const val TAG = "ProofPhotoUploads"

        /**
         * Shown when an upload returned no URL.
         *
         * Deliberately does not name a cause. The ways it can happen — not signed in, not a
         * participant on the job, the job not yet in a state that accepts proof, or Storage refusing
         * the object — are indistinguishable from the client, and inventing a specific reason would be
         * the same over-claim as the placeholder photo this replaces.
         */
        const val UPLOAD_REFUSED_NO_DETAIL =
            "the server did not confirm the upload. Check that you are online and that this job is assigned to you, then try again."
    }
}
