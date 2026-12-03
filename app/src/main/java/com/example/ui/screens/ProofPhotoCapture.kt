package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.repository.ProofPhotoPolicy
import com.example.ui.components.ProofPhotoSlot
import com.example.ui.viewmodel.SkillsExchangeViewModel

/**
 * SEC-008 / AUDIT-C-PHOTO: the picker behind the escrow sheet's "attach proof photo" controls.
 *
 * Extracted from `MainScreen` (one of the eleven classes over the 800-line budget the size guard
 * tracks). The sheet is a pure composable and cannot open an activity result itself, so this holds
 * the launcher and remembers which slot the worker tapped while the picker is in front of them.
 *
 * The chosen URI is filed immediately and the outcome is entirely the view model's: a URL that
 * Storage issued, or a refusal the sheet renders. Nothing here can produce a placeholder — the old
 * code did, by assigning the drawable name `img_after_repair` to the job row on tap.
 */
class ProofPhotoCapture internal constructor(
    val isUploading: Boolean,
    val error: String?,
    private val launchPicker: (ProofPhotoPolicy.Slot) -> Unit
) {
    /** Opens the system picker for [slot]; the result is filed against the open job. */
    fun pick(slot: ProofPhotoSlot) {
        launchPicker(
            when (slot) {
                ProofPhotoSlot.BEFORE -> ProofPhotoPolicy.Slot.BEFORE
                ProofPhotoSlot.AFTER -> ProofPhotoPolicy.Slot.AFTER
            }
        )
    }
}

/**
 * Wires the picker to [viewModel] for [jobId] (the open job), or to nothing when no job is open.
 *
 * A null [jobId] cannot select a file: the launcher is still created (composables cannot create one
 * conditionally without breaking their own recomposition), but the result is dropped, so a picker
 * that outlived its sheet files nothing.
 */
@Composable
fun rememberProofPhotoCapture(viewModel: SkillsExchangeViewModel, jobId: String?): ProofPhotoCapture {
    var pendingSlot by remember { mutableStateOf<ProofPhotoPolicy.Slot?>(null) }
    val isUploading by viewModel.proofPhotos.isUploading.collectAsStateWithLifecycle()
    val error by viewModel.proofPhotos.error.collectAsStateWithLifecycle()

    val picker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        val slot = pendingSlot
        pendingSlot = null
        if (uri != null && slot != null && jobId != null) {
            viewModel.proofPhotos.file(jobId, slot, uri)
        }
    }

    return ProofPhotoCapture(isUploading = isUploading, error = error) { slot ->
        viewModel.proofPhotos.clearError()
        pendingSlot = slot
        picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
    }
}
