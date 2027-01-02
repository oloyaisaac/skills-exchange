package com.example.ui.components

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.R
import com.example.ui.a11y.minTouchTarget
import com.example.ui.theme.AmberUrgent
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.Slate100
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900

/**
 * SEC-008 / AUDIT-C-PHOTO: the ground-proof section of the escrow sheet -- "before" and "after"
 * photographs, and (for the assigned worker only) the control that files one.
 *
 * This lives in its own file because the escrow sheet is already one of the eleven classes over the
 * 800-line budget, and the guard that tracks them (`scripts/check_class_sizes.mjs`) fails when a
 * registered file grows. The section is also where the worst defect in the sheet was, and a defect
 * that made evidence fictional deserves to be visible rather than buried at line 1600 of a drawer:
 *
 *  - the "before" card answered `job.beforePhotoUrl ?: "img_before_leak"`, so a job with NO proof
 *    displayed a stock picture of a leaking pipe, labelled "BEFORE JOB";
 *  - the "after" card had no picker: tapping it assigned the literal `"img_after_repair"` and
 *    reported it as an uploaded URL, recording evidence nobody captured.
 *
 * Nothing here invents a URL. A job without proof renders the reason; a filed photo is a URL the
 * server can answer for; a refused upload is shown as a refusal.
 */
@Composable
fun ProofPhotoSection(
    beforePhotoUrl: String?,
    afterPhotoUrl: String?,
    canAttach: Boolean,
    isUploading: Boolean,
    uploadError: String?,
    onAttach: (ProofPhotoSlot) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = stringResource(R.string.proofphotose_ground_proof_verification),
            fontSize = 11.sp,
            fontWeight = FontWeight.ExtraBold,
            letterSpacing = 0.5.sp,
            color = Slate500
        )

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            ProofPhotoCard(
                label = stringResource(R.string.proof_before_heading),
                url = beforePhotoUrl,
                missingText = stringResource(R.string.proof_before_missing),
                accent = Slate900,
                modifier = Modifier.weight(1f)
            )
            ProofPhotoCard(
                label = stringResource(R.string.proof_after_heading),
                url = afterPhotoUrl,
                missingText = stringResource(R.string.proof_after_missing),
                accent = IndustrialEmerald,
                modifier = Modifier.weight(1f)
            )
        }

        // Ground proof is the assignee's to file: `storage.rules` limits writes in a job's folder to
        // its participants, and the caller passes `canAttach` from the sheet's existing "this viewer
        // is the assigned worker" signal. A resident is never offered an upload the server denies.
        if (canAttach) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ProofAttachButton(
                    label = stringResource(
                        if (beforePhotoUrl.isNullOrBlank()) R.string.proof_attach_before
                        else R.string.proof_replacing
                    ),
                    enabled = !isUploading,
                    onClick = { onAttach(ProofPhotoSlot.BEFORE) },
                    modifier = Modifier.weight(1f)
                )
                ProofAttachButton(
                    label = stringResource(
                        if (afterPhotoUrl.isNullOrBlank()) R.string.proof_attach_after
                        else R.string.proof_replacing
                    ),
                    enabled = !isUploading,
                    onClick = { onAttach(ProofPhotoSlot.AFTER) },
                    modifier = Modifier.weight(1f)
                )
            }
            if (isUploading) {
                Text(
                    text = stringResource(R.string.proof_uploading),
                    fontSize = 11.sp,
                    color = Slate500,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
            if (uploadError != null) {
                // AUDIT-C-PHOTO: a failed upload must be visible. Filing a local URL for a file that
                // never reached Storage is the same defect as a placeholder picture.
                Text(
                    text = stringResource(R.string.proof_upload_failed, uploadError),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = AmberUrgent,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
            Text(
                text = stringResource(R.string.proof_not_an_upload),
                fontSize = 10.sp,
                color = Slate500,
                modifier = Modifier.padding(top = 4.dp)
            )
        }
    }
}

/** One "attach" control; disabled while an upload is in flight so it cannot be double-tapped. */
@Composable
private fun ProofAttachButton(
    label: String,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.minTouchTarget(),
        shape = RoundedCornerShape(6.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, Slate300)
    ) {
        Icon(
            imageVector = Icons.Default.AddAPhoto,
            contentDescription = null,
            tint = Slate700,
            modifier = Modifier.size(16.dp)
        )
        Spacer(Modifier.width(4.dp))
        Text(text = label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
    }
}

/** Which ground-proof photograph a control files. The names match the job columns. */
enum class ProofPhotoSlot { BEFORE, AFTER }

/**
 * One proof photograph, exactly as the job row holds it.
 *
 * A null or blank url renders the reason instead of a picture: the resident is about to release money
 * against this image, so a bundled placeholder must never stand in for it.
 */
@Composable
fun ProofPhotoCard(
    label: String,
    url: String?,
    missingText: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
            .height(130.dp)
            .border(1.dp, if (url.isNullOrBlank()) AmberUrgent else accent, RoundedCornerShape(8.dp)),
        shape = RoundedCornerShape(8.dp),
        colors = CardDefaults.cardColors(containerColor = Slate100)
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            if (url.isNullOrBlank()) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(8.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(
                        imageVector = Icons.Outlined.PhotoCamera,
                        contentDescription = null,
                        tint = Slate500,
                        modifier = Modifier.size(22.dp)
                    )
                    Text(
                        text = missingText,
                        fontSize = 10.sp,
                        color = Slate700,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }
            } else {
                AsyncImage(
                    model = url,
                    contentDescription = label,
                    modifier = Modifier.fillMaxSize(),
                    contentScale = ContentScale.Crop
                )
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(6.dp),
                    shape = RoundedCornerShape(4.dp),
                    color = accent.copy(alpha = 0.85f)
                ) {
                    Text(
                        text = label,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }
        }
    }
}
