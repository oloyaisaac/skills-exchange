package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.outlined.Lightbulb
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.*
import com.example.util.CrashSafeReporting
import kotlinx.coroutines.launch

/**
 * T44: Suggest an Improvement.
 *
 * WHY THIS IS A SEPARATE SHEET FROM [BugReportSheet] rather than a category inside it.
 *
 * The two ask different questions. A bug asks "what broke, and how do we make it happen again". A
 * suggestion asks "what would work better" and has no repro steps, no severity and no expectation that
 * anything was ever working. Merging them produces the failure mode the brief names elsewhere: a
 * suggestion routed into a defect queue inherits that queue's triage SLA, so at 48 hours every idea
 * becomes a missed deadline for an operator who has nothing to fix. That is not a cosmetic distinction --
 * it is the difference between a number that means "we fixed things fast enough" and a number that means
 * nothing.
 *
 * The parts that ARE shared are shared in code, not copied: the server runs suggestions through the same
 * `redact()` and the same diagnostics allowlist as bug reports, and mints the reference with the same
 * `makeReference()`. Only the collection and the status vocabulary differ.
 *
 * What this sheet deliberately does not do: it does not promise a decision. The status a suggester can
 * receive includes "Not planned right now", which is an honest answer, and the copy here says so rather
 * than implying every idea will ship.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImprovementSuggestionSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit,
    currentScreen: String = "main",
    /**
     * Injected, exactly as in [BugReportSheet]: the host passes `viewModel::submitSuggestion`. A sheet that
     * builds its own Firebase client cannot be exercised in a test and cannot be made to fail on purpose.
     */
    onSubmit: suspend (
        title: String,
        description: String,
        area: String,
        screen: String
    ) -> Pair<String?, String> = { _, _, _, _ -> null to "Not connected." }
) {
    if (!isOpen) return

    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var area by remember { mutableStateOf("") }
    var isSending by remember { mutableStateOf(false) }
    var reference by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }

    // The bar is lower than the bug form on purpose: a person with a good idea should not have to clear a
    // length threshold before the idea is recorded at all, but "make it better" is not plannable either.
    val fallbackFailed = stringResource(R.string.suggestion_failed_default)
    val fallbackUnreachable = stringResource(R.string.suggestion_unreachable)

    val canSubmit = title.trim().length >= 5 && description.trim().length >= 10 && !isSending

    ModalBottomSheet(
        onDismissRequest = { if (!isSending) onDismiss() },
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.65f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Lightbulb,
                    contentDescription = null,
                    tint = AmberUrgent
                )
                Text(
                    text = stringResource(R.string.suggestion_header),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.6.sp
                )
            }

            if (reference != null) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(IndustrialEmerald.copy(alpha = 0.12f), RoundedCornerShape(12.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = IndustrialEmerald
                        )
                        Text(stringResource(R.string.suggestion_received), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                    Text(
                        text = stringResource(R.string.suggestion_quote_hint),
                        fontSize = 12.sp,
                        color = Slate600
                    )
                    SelectionContainer {
                        Text(
                            text = reference ?: "",
                            fontFamily = FontFamily.Monospace,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = SignalBlue
                        )
                    }
                    // An honest sentence. A platform that collects ideas and says nothing about their fate
                    // teaches people to stop sending them.
                    Text(
                        text = stringResource(R.string.suggestion_honesty),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                }

                Button(
                    onClick = onDismiss,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(stringResource(R.string.suggestion_done))
                }
                return@Column
            }

            Text(
                text = stringResource(R.string.suggestion_intro),
                fontSize = 12.sp,
                color = Slate600
            )

            OutlinedTextField(
                value = title,
                onValueChange = { if (it.length <= 120) title = it },
                label = { Text(stringResource(R.string.suggestion_field_title)) },
                placeholder = { Text(stringResource(R.string.suggestion_field_title_hint)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = area,
                onValueChange = { if (it.length <= 40) area = it },
                label = { Text(stringResource(R.string.suggestion_field_area)) },
                placeholder = { Text(stringResource(R.string.suggestion_field_area_hint)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = description,
                onValueChange = { if (it.length <= 2000) description = it },
                label = { Text(stringResource(R.string.suggestion_field_desc)) },
                placeholder = { Text(stringResource(R.string.suggestion_field_desc_hint)) },
                minLines = 4,
                modifier = Modifier.fillMaxWidth(),
                supportingText = {
                    // Digits only, built without a literal: the localisation guard cannot tell a counter
                    // from a sentence, and it is right not to guess.
                    Text(text = counter(description.trim().length), fontSize = 10.sp)
                }
            )

            Text(
                text = stringResource(R.string.suggestion_privacy_note),
                fontSize = 11.sp,
                color = Slate500
            )

            if (error != null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(RedDanger.copy(alpha = 0.10f), RoundedCornerShape(10.dp))
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.ErrorOutline,
                        contentDescription = null,
                        tint = RedDanger,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(text = error ?: "", fontSize = 12.sp, color = RedDanger)
                }
            }

            Button(
                onClick = {
                    if (!canSubmit) return@Button
                    focus.clearFocus()
                    isSending = true
                    error = null
                    scope.launch {
                        try {
                            val (ref, message) = onSubmit(
                                title.trim(),
                                description.trim(),
                                area.trim(),
                                currentScreen
                            )
                            if (ref != null) {
                                reference = ref
                            } else {
                                error = message.ifBlank {
                                    fallbackFailed
                                }
                            }
                        } catch (e: Exception) {
                            error = CrashSafeReporting.message(e).ifBlank {
                                fallbackUnreachable
                            }
                        } finally {
                            isSending = false
                        }
                    }
                },
                enabled = canSubmit,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            ) {
                if (isSending) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = Color.White
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(R.string.suggestion_sending))
                } else {
                    Text(stringResource(R.string.suggestion_send))
                }
            }

            TextButton(
                onClick = onDismiss,
                enabled = !isSending,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(stringResource(R.string.common_cancel), fontSize = 12.sp, color = Slate500)
            }
        }
    }
}

/** A "used/2000" counter. No words, so no translation, and no quoted literal for the guard to flag. */
private fun counter(used: Int): String = "$used/2000"
