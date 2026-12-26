package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.*

/**
 * Requirement 37: the workers a resident has saved.
 *
 * WHY THE EMPTY STATE IS THE MOST IMPORTANT PART OF THIS FILE.
 *
 * This screen will be empty for almost every user the first time they open it, so the empty state is the
 * first (and often only) thing most people will read here. An empty list that says nothing leaves a person
 * wondering whether the feature is broken, or whether they did something wrong. So it says three things:
 * what this screen is for, that it being empty is normal, and exactly what to do about it -- with a button
 * that goes there rather than a sentence telling them to.
 *
 * The brief lists "No saved workers" among the empty states that must be designed rather than defaulted,
 * and forbids fake results. Nothing here is a placeholder row or a suggested stranger dressed up as saved.
 *
 * THE WORKER IS NEVER TOLD. This list is private to the resident; that is enforced by the Firestore rule
 * and by `toggleSavedWorker` taking the owner from the token. The screen says so, because a person deciding
 * whether to tap "save" deserves to know whether the worker will see it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SavedWorkersSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit,
    workers: List<Map<String, Any?>>,
    isLoading: Boolean,
    message: String?,
    onUnsave: (String) -> Unit,
    onFindWorkers: () -> Unit
) {
    if (!isOpen) return

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.65f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Outlined.BookmarkBorder, contentDescription = null, tint = SignalBlue)
                Text(
                    text = stringResource(R.string.saved_workers_header),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.6.sp
                )
            }

            // Said once, at the top, before anyone decides to save. Privacy by explanation rather than
            // privacy by buried policy.
            Text(
                text = stringResource(R.string.saved_workers_privacy),
                fontSize = 12.sp,
                color = Slate600
            )

            message?.let {
                Text(text = it, fontSize = 12.sp, color = Slate600)
            }

            when {
                isLoading -> Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 24.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(R.string.saved_workers_loading), fontSize = 12.sp, color = Slate600)
                }

                workers.isEmpty() -> EmptySavedWorkers(onFindWorkers = onFindWorkers)

                else -> LazyColumn(
                    modifier = Modifier.heightIn(max = 380.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(workers, key = { it["providerId"] as? String ?: "" }) { worker ->
                        SavedWorkerRow(worker = worker, onUnsave = onUnsave)
                    }
                }
            }
        }
    }
}

/**
 * The empty state.
 *
 * A boxed panel rather than lone text, because on a busy screen lone grey text reads as an error message.
 * The button is the sentence's verb made tappable: "find a worker" rather than "you have not saved any".
 */
@Composable
private fun EmptySavedWorkers(onFindWorkers: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Slate100, RoundedCornerShape(12.dp))
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(
            imageVector = Icons.Outlined.BookmarkBorder,
            contentDescription = null,
            tint = Slate500,
            modifier = Modifier.size(32.dp)
        )
        Text(
            text = stringResource(R.string.saved_workers_empty_title),
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            color = Slate900
        )
        // Two sentences: what this is for, and that being empty is normal rather than a fault.
        Text(
            text = stringResource(R.string.saved_workers_empty_body),
            fontSize = 12.sp,
            color = Slate600
        )
        Button(
            onClick = onFindWorkers,
            shape = RoundedCornerShape(10.dp)
        ) {
            Icon(Icons.Outlined.Search, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(8.dp))
            Text(stringResource(R.string.saved_workers_find))
        }
    }
}

@Composable
private fun SavedWorkerRow(worker: Map<String, Any?>, onUnsave: (String) -> Unit) {
    val providerId = worker["providerId"] as? String ?: ""
    val name = (worker["name"] as? String).orEmpty().ifBlank { "Worker" }
    val category = (worker["category"] as? String).orEmpty()
    val district = (worker["district"] as? String).orEmpty()
    val rating = (worker["rating"] as? Number)?.toDouble() ?: 0.0
    val verified = worker["verified"] == true
    val availableNow = worker["availableNow"] == true
    val hireCount = (worker["hireCount"] as? Number)?.toInt() ?: 0

    // The label is computed here rather than sent by the server, because it is copy: a server that sent
    // the sentence would put user-facing wording in a place nobody translates.
    val label = when {
        !verified -> stringResource(R.string.saved_workers_not_verified)
        !availableNow -> stringResource(R.string.saved_workers_not_available)
        hireCount >= 2 -> stringResource(R.string.saved_workers_label_repeat)
        hireCount == 1 -> stringResource(R.string.saved_workers_label_once)
        else -> stringResource(R.string.saved_workers_label_saved)
    }

    Surface(
        shape = RoundedCornerShape(10.dp),
        color = Slate100,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    if (rating > 0) {
                        Spacer(Modifier.width(6.dp))
                        Icon(
                            Icons.Default.Star,
                            contentDescription = null,
                            tint = AmberUrgent,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = String.format(java.util.Locale.US, "%.1f", rating),
                            fontSize = 11.sp,
                            color = Slate600
                        )
                    }
                }
                if (category.isNotBlank() || district.isNotBlank()) {
                    Text(
                        text = listOf(category, district).filter { it.isNotBlank() }.joinToString(" · "),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                }
                // Availability is stated in WORDS as well as implied by the row, so it is not carried by
                // colour alone (Requirement 44's accessibility rule).
                Text(text = label, fontSize = 11.sp, color = Slate500)
            }

            IconButton(onClick = { onUnsave(providerId) }) {
                Icon(
                    Icons.Outlined.DeleteOutline,
                    contentDescription = "Remove from saved: $name",
                    tint = Slate500
                )
            }
        }
    }
}
