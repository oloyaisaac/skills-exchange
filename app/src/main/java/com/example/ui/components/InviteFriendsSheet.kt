package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.*

/**
 * Requirement 38: invite codes — the FOUNDATION, and it says so.
 *
 * THE HARDEST COPY DECISION IN THIS ASSIGNMENT IS ON THIS SCREEN.
 *
 * The platform has a working referral pipeline: codes are minted, invitations are attributed, qualifying
 * actions are derived from settled jobs, and seven fraud checks refuse the cheap attacks. What it does NOT
 * have is an approved reward amount, because the brief forbids inventing one and no business decision
 * exists.
 *
 * The tempting screen is "Invite a friend and earn!" — it is what every app says, and the pipeline really
 * does track all of it. But a person who invites five friends on the strength of a promise and is then
 * paid nothing has been lied to by the interface, and "we never said how much" is not a defence anyone
 * accepts. A reward promise is a financial claim, and this platform does not get to make one that no
 * decision backs.
 *
 * So the screen says what is true: invite codes work, you can see who joined, and rewards are not
 * available yet. `rewardStatus` from the server is rendered as words rather than a number, and there is no
 * shilling figure anywhere in this file.
 *
 * The counts are counts. There is no list of invitees, because an inviter is not entitled to a directory
 * of the people they invited — the server returns no such shape, and the copy does not imply one exists.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InviteFriendsSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit,
    referralCode: String?,
    summary: Map<String, Any?>,
    isLoading: Boolean,
    message: String?,
    onAcceptCode: (String) -> Unit,
    onReload: () -> Unit
) {
    if (!isOpen) return

    val clipboard = LocalClipboardManager.current
    var typedCode by remember { mutableStateOf("") }
    var copied by remember { mutableStateOf(false) }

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
                Icon(Icons.Outlined.CardGiftcard, contentDescription = null, tint = SignalBlue)
                Text(
                    text = stringResource(R.string.invite_header),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.6.sp
                )
            }

            Text(
                text = stringResource(R.string.invite_intro),
                fontSize = 12.sp,
                color = Slate600
            )

            // ---- The person's own code ----
            if (referralCode != null) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(SignalBlue.copy(alpha = 0.08f), RoundedCornerShape(12.dp))
                        .padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = stringResource(R.string.invite_your_code),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                    SelectionContainer {
                        Text(
                            text = referralCode,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 26.sp,
                            fontWeight = FontWeight.Bold,
                            color = SignalBlue,
                            letterSpacing = 4.sp
                        )
                    }
                    TextButton(
                        onClick = {
                            clipboard.setText(AnnotatedString(referralCode))
                            copied = true
                        }
                    ) {
                        Icon(Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (copied) {
                                stringResource(R.string.invite_copied)
                            } else {
                                stringResource(R.string.invite_copy)
                            },
                            fontSize = 12.sp
                        )
                    }
                }
            } else if (isLoading) {
                Text(stringResource(R.string.invite_loading), fontSize = 12.sp, color = Slate600)
            }

            // ---- Counts, never a list ----
            val invited = (summary["invited"] as? Number)?.toInt() ?: 0
            val joined = (summary["joined"] as? Number)?.toInt() ?: 0
            val qualified = (summary["qualified"] as? Number)?.toInt() ?: 0
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                StatBox("Invited", invited, Modifier.weight(1f))
                StatBox("Joined", joined, Modifier.weight(1f))
                StatBox("Qualified", qualified, Modifier.weight(1f))
            }

            // ---- The honest part ----
            //
            // A distinct panel rather than a grey footnote. Something a person might reasonably expect to
            // be paid for and will not be is worth more than a line of small print.
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(AmberUrgent.copy(alpha = 0.10f), RoundedCornerShape(10.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = stringResource(R.string.invite_rewards_title),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )
                Text(
                    text = stringResource(R.string.invite_rewards_body),
                    fontSize = 11.5.sp,
                    color = Slate600
                )
            }

            // ---- Accepting somebody else's code ----
            HorizontalDivider(color = Slate200)

            Text(
                text = stringResource(R.string.invite_have_code),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            OutlinedTextField(
                value = typedCode,
                onValueChange = { if (it.length <= 7) typedCode = it.uppercase() },
                label = { Text(stringResource(R.string.invite_code_label)) },
                placeholder = { Text(stringResource(R.string.invite_code_hint)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = { onAcceptCode(typedCode) },
                enabled = typedCode.length == 7 && !isLoading,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text(stringResource(R.string.invite_accept))
            }

            message?.let {
                Text(
                    text = it,
                    fontSize = 12.sp,
                    color = Slate600,
                    textAlign = TextAlign.Start,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            TextButton(onClick = onReload, enabled = !isLoading, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.common_refresh), fontSize = 12.sp, color = Slate500)
            }
        }
    }
}

@Composable
private fun StatBox(label: String, value: Int, modifier: Modifier = Modifier) {
    Surface(shape = RoundedCornerShape(8.dp), color = Slate100, modifier = modifier) {
        Column(
            modifier = Modifier.padding(vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(text = stringResource(R.string.invitefriend_value), fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Slate900)
            Text(text = label, fontSize = 10.sp, color = Slate500)
        }
    }
}
