package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.remote.LicenceQueueRow

/**
 * GAP-010: the reviewer's licence desk.
 *
 * WHY THIS EXISTS: without it, the licensing feature was a submit-and-never-review pair. A worker
 * gave a reference, `submitTradeLicence` stored it PENDING, and `reviewTradeLicence` -- complete,
 * capability-gated and audited -- had no caller at all. The consequence was not a missing screen but
 * a broken promise: every regulated trade was unquotable, because no licence could ever reach
 * APPROVED, while the worker was told their reference "will be reviewed".
 *
 * WHAT IT DELIBERATELY DOES NOT DO. It never decides whether a row is actionable, and it never
 * derives "outstanding" from a status string. The server sends `awaitingDecision` and `expired`, and
 * this sheet renders them. A second copy of those rules in Compose would eventually disagree with the
 * server's, and the disagreement would appear as an Approve button on a row the server already closed.
 *
 * It also does not claim the reference is verified. The reviewer reads a number and decides; nothing
 * here compares it against an issuing authority, and the copy says so.
 */
@Composable
fun TradeLicenceQueueSheet(
    isOpen: Boolean,
    rows: List<LicenceQueueRow>,
    isLoading: Boolean,
    errorMessage: String?,
    selected: LicenceQueueRow?,
    note: String,
    expiresAtInput: String,
    isDeciding: Boolean,
    decisionMessage: String?,
    onRefresh: () -> Unit,
    onSelect: (LicenceQueueRow?) -> Unit,
    onNoteChange: (String) -> Unit,
    onExpiryChange: (String) -> Unit,
    onDecide: (String) -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            text = stringResource(R.string.licence_queue_title),
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = stringResource(R.string.licence_queue_body),
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onRefresh, enabled = !isLoading) {
                Text(stringResource(R.string.licence_queue_refresh))
            }
            Text(
                text = "${rows.size} waiting",
                fontSize = 11.sp,
                modifier = Modifier.padding(top = 10.dp)
            )
        }
        if (isLoading) {
            Text(stringResource(R.string.licence_queue_loading), fontSize = 11.sp)
        }
        if (errorMessage != null) {
            // The server's sentence, verbatim: a missing capability is named in it, and replacing it
            // with a generic failure would leave the operator unable to tell a role problem from an
            // outage.
            Text(errorMessage, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        }
        if (decisionMessage != null) {
            Text(decisionMessage, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        }
        if (rows.isEmpty() && !isLoading) {
            Text(stringResource(R.string.licence_queue_empty), fontSize = 11.sp)
        }
        for (row in rows) {
            LicenceQueueCard(
                row = row,
                isSelected = selected?.workerUid == row.workerUid && selected?.trade == row.trade,
                onSelect = { onSelect(if (selected?.workerUid == row.workerUid &&
                    selected?.trade == row.trade
                ) null else row) }
            )
        }
        if (selected != null) {
            LicenceDecisionForm(
                row = selected,
                note = note,
                expiresAtInput = expiresAtInput,
                isDeciding = isDeciding,
                onNoteChange = onNoteChange,
                onExpiryChange = onExpiryChange,
                onDecide = onDecide,
                onCancel = { onSelect(null) }
            )
        }
        TextButton(onClick = onDismiss) {
            Text(stringResource(R.string.licence_dismiss))
        }
    }
}

@Composable
private fun LicenceQueueCard(
    row: LicenceQueueRow,
    isSelected: Boolean,
    onSelect: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = "${row.trade} — ${row.workerUid}",
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = stringResource(R.string.licence_queue_reference, row.reference),
                fontSize = 11.sp
            )
            // An expired submission is PENDING and will stay PENDING until somebody acts, so the
            // reviewer is told plainly what the right decision is. Approving it would create an
            // approval the quote rule honours and then stops honouring at the same instant.
            if (row.expired) {
                Text(
                    text = stringResource(R.string.licence_queue_expired),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
            OutlinedButton(onClick = onSelect) {
                Text(if (isSelected) stringResource(R.string.licence_dismiss)
                else stringResource(R.string.licence_queue_approve))
            }
        }
    }
}

@Composable
private fun LicenceDecisionForm(
    row: LicenceQueueRow,
    note: String,
    expiresAtInput: String,
    isDeciding: Boolean,
    onNoteChange: (String) -> Unit,
    onExpiryChange: (String) -> Unit,
    onDecide: (String) -> Unit,
    onCancel: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = "${row.trade} — ${row.workerUid}",
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
            OutlinedTextField(
                value = expiresAtInput,
                onValueChange = onExpiryChange,
                label = { Text(stringResource(R.string.licence_queue_expiry_label)) },
                singleLine = true,
                enabled = !isDeciding,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = note,
                onValueChange = onNoteChange,
                label = { Text(stringResource(R.string.licence_queue_note_label)) },
                enabled = !isDeciding,
                minLines = 2,
                modifier = Modifier.fillMaxWidth()
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { onDecide("APPROVED") },
                    enabled = !isDeciding,
                    modifier = Modifier.weight(1f)
                ) { Text(stringResource(R.string.licence_queue_approve)) }
                OutlinedButton(
                    onClick = { onDecide("REJECTED") },
                    // The server refuses a refusal with no reason, and requiring it here means the
                    // operator sees the form's own guidance rather than a round trip.
                    enabled = !isDeciding && note.trim().length >= 10,
                    modifier = Modifier.weight(1f)
                ) { Text(stringResource(R.string.licence_queue_reject)) }
            }
        }
    }
}
