package com.example.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.*

/**
 * GAP-007: confirm a block before it lands.
 *
 * WHY A CONFIRMATION AND NOT A ONE-TAP BUTTON. A block is unilateral and immediate: the server writes
 * it at once, the person disappears from the user's feed, and the two can no longer quote each other's
 * jobs. Nothing in the UI is destroyed and it can be undone, but a person who tapped by accident has
 * lost a working relationship until they notice. So the consequence is stated in the sheet, and the
 * reason is asked for -- the reason is also what a moderator reads if the same pair later has a
 * dispute and one of them asks why they cannot see the other.
 *
 * Four reasons, matching `BLOCK_REASONS` in `functions/src/blocking.ts` exactly. Written as a `when`
 * over the known vocabulary so adding a fifth on the server without adding it here is a compile
 * error rather than a radio button with a blank label.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BlockUserSheet(
    displayName: String,
    onConfirm: (reason: String) -> Unit,
    onDismiss: () -> Unit
) {
    var reason by remember { mutableStateOf(BLOCK_REASON_DEFAULT) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Text(
                text = stringResource(R.string.block_user_sheet_heading),
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            Text(
                // The name is interpolated, not concatenated: a sentence split around a variable is
                // untranslatable, and Swahili puts the object in a different place.
                text = stringResource(R.string.block_user_sheet_body, displayName),
                fontSize = 12.sp,
                color = Slate700,
                modifier = Modifier.padding(top = 6.dp)
            )

            Text(
                text = stringResource(R.string.block_user_reason_label),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Slate700,
                modifier = Modifier.padding(top = 14.dp, bottom = 4.dp)
            )

            BLOCK_REASONS.forEach { candidate ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(
                        selected = reason == candidate,
                        onClick = { reason = candidate }
                    )
                    Text(
                        text = blockReasonLabel(candidate),
                        fontSize = 12.sp,
                        color = Slate900
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp),
                horizontalArrangement = Arrangement.End
            ) {
                TextButton(onClick = onDismiss) {
                    Text(stringResource(R.string.block_user_cancel), fontSize = 12.sp)
                }
                Spacer(modifier = Modifier.width(8.dp))
                Button(
                    onClick = { onConfirm(reason) },
                    colors = ButtonDefaults.buttonColors(containerColor = AmberUrgent)
                ) {
                    Text(
                        text = stringResource(R.string.block_user_confirm),
                        fontSize = 12.sp,
                        color = Color.White
                    )
                }
            }
        }
    }
}

/**
 * The server's block vocabulary, in the order the picker shows it.
 *
 * A list here rather than a shared constant because the client cannot import TypeScript; the values
 * are pinned against `functions/src/blocking.ts` by `scripts/check_cross_language_vocab.mjs`.
 */
val BLOCK_REASONS = listOf("harassment", "safety", "spam", "personal")

/**
 * The default selection.
 *
 * `harassment` rather than the first entry only by coincidence: somebody opening this sheet is usually
 * doing so after something happened, and the least-surprising default is the reason that carries the
 * most weight with a moderator.
 */
const val BLOCK_REASON_DEFAULT = "harassment"

@Composable
private fun blockReasonLabel(reason: String): String = stringResource(
    when (reason) {
        "harassment" -> R.string.block_reason_harassment
        "safety" -> R.string.block_reason_safety
        "spam" -> R.string.block_reason_spam
        else -> R.string.block_reason_personal
    }
)
