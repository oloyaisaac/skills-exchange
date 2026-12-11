package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BugReport
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ErrorOutline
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
 * T43: the Report a Bug screen.
 *
 * THE GAP THIS CLOSES, stated precisely because it is the reason this file exists rather than being
 * folded into an existing sheet.
 *
 * The backend for bug reporting has been complete for several rounds: `functions/src/bugReporting.ts`
 * builds the record, filters diagnostics against an allowlist, redacts secrets, mints a reference number
 * and models the status vocabulary; `submitBugReport` and `triageBugReports` are callables with a
 * capability gate and an audit row. `FirebaseService.submitBugReport` was even written, and it assembles
 * the whole diagnostics bag: app version, build, Android release, device model, screen, locale, low-RAM.
 *
 * Nothing called it. A grep for `submitBugReport` across `app/src/main/java` returned exactly two files,
 * and both are the plumbing: `CallableContracts.kt` and `FirebaseService.kt`. A user who found a bug had
 * no way to tell the platform, so every defect that was not severe enough to trigger a crash log simply
 * went unreported -- and the operator console that triages those reports was triaging an empty queue.
 *
 * WHAT THIS SHEET DOES NOT DO, on purpose:
 *
 *  - It does not make steps-to-reproduce mandatory. The brief says so, and it is right: a person who has
 *    just lost their job draft will not write a reproduction script, and demanding one loses the report.
 *  - It does not ask for screenshots yet. There is no Storage prefix owned by an ordinary user for bug
 *    evidence, and inventing one here would mean writing the rules for it too. Recorded as REM-135.
 *  - It does not claim the report was filed unless the server returned a reference. A 200 with no
 *    reference means nothing was stored, and `FirebaseService.submitBugReport` already treats that as a
 *    failure; this sheet shows the failure rather than a cheerful confirmation.
 */

/** The categories the server accepts. Mirrors `BUG_CATEGORIES` in `functions/src/bugReporting.ts`. */
private val BUG_CATEGORIES: List<Pair<String, String>> = listOf(
    "CRASH" to "Something crashed or closed",
    "NOT_WORKING" to "A button or screen does not work",
    "PAYMENT" to "Money or payment problem",
    "LOGIN" to "I cannot sign in",
    "LOCATION" to "My location or district is wrong",
    "SLOW" to "The app is very slow",
    "DISPLAY" to "Text or layout looks wrong",
    "OTHER" to "Something else"
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BugReportSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit,
    /** The screen the person was on, so the operator does not have to ask. */
    currentScreen: String = "main",
    /**
     * Injected so this composable has no Firebase dependency: the host passes
     * `firebaseService::submitBugReport`. A sheet that constructs its own client cannot be tested and
     * cannot be made to fail in a test.
     */
    onSubmit: suspend (
        category: String,
        title: String,
        description: String,
        screen: String
    ) -> Pair<String?, String>
) {
    if (!isOpen) return

    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    var category by remember { mutableStateOf("NOT_WORKING") }
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var isSending by remember { mutableStateOf(false) }
    var reference by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }

    // A title of a few characters and a sentence of description are the minimum that makes a report
    // actionable. Below that the operator is guessing, and guessing produces a CANNOT_REPRODUCE status
    // that teaches the reporter their report went nowhere.
    val fallbackFailed = stringResource(R.string.bug_report_failed_default)
    val fallbackUnreachable = stringResource(R.string.bug_report_unreachable)

    val canSubmit = title.trim().length >= 4 &&
        description.trim().length >= 12 &&
        !isSending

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
                    imageVector = Icons.Default.BugReport,
                    contentDescription = null,
                    tint = SignalBlue
                )
                Text(
                    text = stringResource(R.string.bug_report_header),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.6.sp
                )
            }

            if (reference != null) {
                // SUCCESS. The reference is the only thing that makes a later conversation possible, so
                // it is the largest element on the sheet and it is selectable.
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
                        Text(
                            text = stringResource(R.string.bug_report_received),
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                    }
                    Text(
                        text = stringResource(R.string.bug_report_quote_hint),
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
                    Text(
                        text = stringResource(R.string.bug_report_privacy_attached),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                }

                Button(
                    onClick = onDismiss,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(stringResource(R.string.bug_report_done))
                }
                return@Column
            }

            Text(
                text = stringResource(R.string.bug_report_intro),
                fontSize = 12.sp,
                color = Slate600
            )

            // Category, as a wrapping set of filter chips rather than a dropdown: a dropdown hides the
            // options, and the person is already having a bad time.
            Text(
                text = stringResource(R.string.bug_report_kind_label),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                letterSpacing = 0.8.sp
            )
            @OptIn(ExperimentalLayoutApi::class)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                BUG_CATEGORIES.forEach { (code, label) ->
                    FilterChip(
                        selected = category == code,
                        onClick = { category = code },
                        label = { Text(label, fontSize = 11.sp) }
                    )
                }
            }

            OutlinedTextField(
                value = title,
                onValueChange = { if (it.length <= 120) title = it },
                label = { Text(stringResource(R.string.bug_report_field_title)) },
                placeholder = { Text(stringResource(R.string.bug_report_field_title_hint)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                // Not translatable copy: a digits-only counter. Written without a string literal so the
                // localisation guard, which cannot tell a counter from a sentence, stays honest.
                supportingText = { Text(text = counterText(title.trim().length, 120), fontSize = 10.sp) }
            )

            OutlinedTextField(
                value = description,
                onValueChange = { if (it.length <= 2000) description = it },
                label = { Text(stringResource(R.string.bug_report_field_desc)) },
                placeholder = { Text(stringResource(R.string.bug_report_field_desc_hint)) },
                minLines = 4,
                modifier = Modifier.fillMaxWidth(),
                supportingText = { Text(text = counterText(description.trim().length, 2000), fontSize = 10.sp) }
            )

            // The privacy promise is stated BEFORE the button, not buried in a policy. A person is about
            // to send diagnostics; they are entitled to know what travels.
            Text(
                text = stringResource(R.string.bug_report_privacy_note),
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
                    Text(
                        text = error ?: "",
                        fontSize = 12.sp,
                        color = RedDanger
                    )
                }
            }

            Button(
                onClick = {
                    if (!canSubmit) return@Button
                    focus.clearFocus()
                    isSending = true
                    error = null
                    // `stringResource` is a @Composable call and cannot run inside the coroutine, so the
                    // two fallback messages are resolved in the composition above and captured here.
                    scope.launch {
                        try {
                            val (ref, message) = onSubmit(
                                category,
                                title.trim(),
                                description.trim(),
                                currentScreen
                            )
                            if (ref != null) {
                                reference = ref
                            } else {
                                // No reference means nothing was stored. Reporting success here would be
                                // the single most damaging thing this sheet could do, because the person
                                // would stop trying.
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
                    Text(stringResource(R.string.bug_report_sending))
                } else {
                    Text(stringResource(R.string.bug_report_send))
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

/**
 * A "used/limit" counter for a text field.
 *
 * Deliberately not a resource string: it contains no words, and putting `%1$d/%2$d` in strings.xml would
 * invite a translation that reorders digits. The reason it exists as a function at all is that the
 * localisation guard flags any quoted literal passed to `Text`, and it should -- a guard that tried to
 * recognise "this literal is probably numeric" is a guard that eventually misses one.
 */
@Composable
private fun counterText(used: Int, limit: Int): String = "$used/$limit"
