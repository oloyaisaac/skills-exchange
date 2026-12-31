package com.example.ui.components

import com.example.data.remote.WorkerTrainingStatus
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Policy
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material3.*
import androidx.compose.runtime.*
import com.example.util.UgandaAdminUnits
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.db.GuarantorEntity
import com.example.data.remote.AccountDeletionRules
import com.example.data.remote.DeletionStep
import com.example.ui.theme.*
import com.example.ui.viewmodel.DataAccessRequestState
import com.example.ui.viewmodel.PrivacyConsentState
import com.example.ui.viewmodel.SkillsExchangeViewModel
import com.example.util.GuarantorDraft
import com.example.util.SecureScreen
import androidx.compose.material3.MaterialTheme

/**
 * R06-P2-01 / R06-P2-02 / R06-P2-05: the account-deletion dialog.
 *
 * It is driven by the deletion [step] rather than closing itself on tap. The old version called the
 * ViewModel and dismissed in the same frame, so a failed purge looked like success and a stale
 * session left the person with no way forward. Now the dialog:
 *
 *  * names Cloud Storage photos as part of what is purged (they were never deleted before);
 *  * stays open while the server purges, and cannot be dismissed mid-purge;
 *  * offers a real in-app re-authentication step (Google re-consent or an SMS code) instead of
 *    "sign out and sign in again";
 *  * reports success only when the purge *and* the sign-in removal both succeeded.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountDeletionDialog(
    isOpen: Boolean,
    step: DeletionStep = DeletionStep.CONFIRM,
    message: String? = null,
    codeSent: Boolean = false,
    accountPhone: String? = null,
    onDismiss: () -> Unit = {},
    onConfirmDeleteAccount: () -> Unit = {},
    onReauthWithGoogle: (idToken: String) -> Unit = {},
    onStartPhoneReauth: (phone: String) -> Unit = {},
    onConfirmPhoneReauth: (code: String) -> Unit = {},
    onReset: () -> Unit = {}
) {
    // R02-P2-06: account/identity surface — block screenshots and recents preview.
    SecureScreen()
    if (!isOpen) return

    var confirmationText by remember { mutableStateOf("") }
    var phoneNumber by remember(accountPhone) { mutableStateOf(accountPhone.orEmpty()) }
    var otpCode by remember { mutableStateOf("") }
    var googleUnavailable by remember { mutableStateOf<String?>(null) }
    val isConfirmed = confirmationText.trim().equals("DELETE", ignoreCase = true)
    val context = LocalContext.current

    // R06-P2-05: re-authentication with Google happens inside this dialog, so the person never has
    // to leave the deletion flow (and lose what they were doing) to refresh the 5-minute window.
    val googleLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == android.app.Activity.RESULT_OK) {
            com.google.android.gms.auth.api.signin.GoogleSignIn
                .getSignedInAccountFromIntent(result.data)
                .addOnSuccessListener { account ->
                    val token = account.idToken
                    if (token.isNullOrBlank()) {
                        googleUnavailable = "Google did not return a verifiable token. Use the SMS code instead."
                    } else {
                        googleUnavailable = null
                        onReauthWithGoogle(token)
                    }
                }
                .addOnFailureListener {
                    googleUnavailable = "Google verification was cancelled or failed. Use the SMS code instead."
                }
        }
    }

    val busy = step == DeletionStep.PURGING

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        icon = {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .background(RedDangerLight, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Default.DeleteForever,
                    contentDescription = "Delete Account",
                    tint = RedDanger,
                    modifier = Modifier.size(28.dp)
                )
            }
        },
        title = {
            Text(
                text = when (step) {
                    DeletionStep.REAUTH -> "Verify It Is You"
                    DeletionStep.DONE -> "Account Deleted"
                    else -> "Permanently Delete Account & Data"
                },
                fontSize = 17.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (step == DeletionStep.CONFIRM) {
                    Text(
                        text = stringResource(R.string.account_delete_purge_intro),
                        fontSize = 12.5.sp,
                        color = Slate600
                    )

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
                    ) {
                        Column(
                            modifier = Modifier.padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(stringResource(R.string.account_delete_purge_jobs), fontSize = 11.5.sp, color = Slate700)
                            Text(stringResource(R.string.account_delete_purge_ids), fontSize = 11.5.sp, color = Slate700)
                            // R06-P2-02: Storage objects are now actually removed, and named.
                            Text(stringResource(R.string.account_delete_purge_photos), fontSize = 11.5.sp, color = Slate700)
                            Text(stringResource(R.string.account_delete_purge_money), fontSize = 11.5.sp, color = Slate700)
                            Text(stringResource(R.string.account_delete_purge_device), fontSize = 11.5.sp, color = Slate700)
                        }
                    }

                    Text(
                        text = stringResource(R.string.account_delete_type_prompt),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Slate800
                    )

                    OutlinedTextField(
                        value = confirmationText,
                        onValueChange = { confirmationText = it },
                        placeholder = { Text(stringResource(R.string.acctdlg_delete)) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    )
                }

                if (step == DeletionStep.REAUTH) {
                    Text(
                        text = stringResource(R.string.account_delete_recent_signin),
                        fontSize = 12.5.sp,
                        color = Slate600
                    )
                    Button(
                        onClick = {
                            val client = com.example.util.GoogleSignInHelper.getClient(context)
                            if (client == null) {
                                googleUnavailable = com.example.util.GoogleSignInHelper.NOT_CONFIGURED_MESSAGE
                            } else {
                                googleUnavailable = null
                                googleLauncher.launch(client.signInIntent)
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900, contentColor = Color.White)
                    ) {
                        Text(stringResource(R.string.account_delete_verify_google))
                    }
                    if (googleUnavailable != null) {
                        Text(text = googleUnavailable!!, fontSize = 11.sp, color = RedDanger)
                    }

                    Text(stringResource(R.string.account_delete_or_code), fontSize = 12.sp, color = Slate800)
                    OutlinedTextField(
                        value = phoneNumber,
                        onValueChange = { phoneNumber = it },
                        placeholder = { Text(stringResource(R.string.account_delete_phone_hint)) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    )
                    OutlinedButton(
                        onClick = { onStartPhoneReauth(phoneNumber) },
                        enabled = phoneNumber.trim().length >= 10,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(if (codeSent) "Resend Code" else "Send Code")
                    }
                    if (codeSent) {
                        OutlinedTextField(
                            value = otpCode,
                            onValueChange = { otpCode = it.filter { ch -> ch.isDigit() }.take(6) },
                            placeholder = { Text(stringResource(R.string.account_delete_code_hint)) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp)
                        )
                        Button(
                            onClick = { onConfirmPhoneReauth(otpCode) },
                            enabled = otpCode.length == 6,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text(stringResource(R.string.account_delete_verify_code))
                        }
                    }
                }

                if (step == DeletionStep.PURGING) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                        Text(
                            text = message ?: AccountDeletionRules.progressLabel(DeletionStep.PURGING),
                            fontSize = 12.5.sp,
                            color = Slate700
                        )
                    }
                    Text(
                        text = stringResource(R.string.account_delete_keep_open),
                        fontSize = 11.sp,
                        color = Slate500
                    )
                }

                if (step == DeletionStep.DONE) {
                    Text(
                        text = message ?: AccountDeletionRules.progressLabel(DeletionStep.DONE),
                        fontSize = 12.5.sp,
                        color = Slate700
                    )
                }

                if (step == DeletionStep.FAILED) {
                    Text(
                        text = message ?: AccountDeletionRules.progressLabel(DeletionStep.FAILED),
                        fontSize = 12.5.sp,
                        color = RedDanger
                    )
                    Text(
                        text = stringResource(R.string.account_delete_kept),
                        fontSize = 11.sp,
                        color = Slate500
                    )
                }
            }
        },
        confirmButton = {
            when (step) {
                DeletionStep.DONE -> Button(
                    onClick = { onReset(); onDismiss() },
                    shape = RoundedCornerShape(8.dp)
                ) { Text(stringResource(R.string.acctdlg_done), fontWeight = FontWeight.Bold) }

                DeletionStep.FAILED -> Button(
                    onClick = { onReset() },
                    colors = ButtonDefaults.buttonColors(containerColor = RedDanger),
                    shape = RoundedCornerShape(8.dp)
                ) { Text(stringResource(R.string.acctdlg_try_again), fontWeight = FontWeight.Bold) }

                DeletionStep.REAUTH -> TextButton(onClick = { if (!busy) onDismiss() }) { Text(stringResource(R.string.acctdlg_cancel)) }

                DeletionStep.PURGING -> Button(
                    onClick = {},
                    enabled = false,
                    shape = RoundedCornerShape(8.dp)
                ) { Text(stringResource(R.string.acctdlg_deleting), fontWeight = FontWeight.Bold) }

                DeletionStep.CONFIRM -> Button(
                    onClick = { onConfirmDeleteAccount() },
                    enabled = isConfirmed,
                    colors = ButtonDefaults.buttonColors(containerColor = RedDanger),
                    shape = RoundedCornerShape(8.dp)
                ) { Text(stringResource(R.string.acctdlg_delete_everything), fontWeight = FontWeight.Bold) }
            }
        },
        dismissButton = if (step == DeletionStep.CONFIRM) {
            {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(8.dp)
                ) { Text(stringResource(R.string.acctdlg_cancel)) }
            }
        } else {
            null
        }
    )
}

/**
 * R09-P2-02 / R09-P2-03 / R09-P2-05: the privacy sheet, with an honest button.
 *
 * The sheet used to end in "I Understand & Agree" calling `onDismiss` — nothing was recorded, so the
 * app's claim of consent rested on a tap that left no trace. It now records the acceptance on the
 * server (version + timestamp + the three grants) and will not report agreement until the receipt
 * exists. It also hosts the two rights the policy promises and the app never offered: a copy of your
 * data, and withdrawal of consent.
 *
 * The copy is corrected too: the account records are access-controlled, not "encryption-at-rest"
 * marketing, and the deletion section states the legal holds rather than implying everything goes.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrivacyAndTermsSheet(
    isOpen: Boolean,
    consentState: PrivacyConsentState,
    consentMessage: String?,
    accessState: DataAccessRequestState,
    accessMessage: String?,
    /** The request id the person can quote when they follow up. Empty until one exists. */
    accessRequestId: String?,
    policyVersion: String,
    onAccept: () -> Unit,
    onWithdraw: () -> Unit,
    onStopMarketing: () -> Unit,
    onRequestDataAccess: () -> Unit,
    onDismiss: () -> Unit
) {
    // R02-P2-06: account/identity surface — block screenshots and recents preview.
    SecureScreen()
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
                .padding(bottom = 32.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(imageVector = Icons.Default.Policy, contentDescription = null, tint = SignalBlue)
                Text(
                    text = stringResource(R.string.acctdlg_privacy_policy_terms_of_service),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.5.sp,
                    color = Slate900
                )
            }

            HorizontalDivider(color = Slate200)

            LegalSection(
                title = R.string.legal_title_data_collection,
                body = R.string.legal_body_data_collection
            )

            LegalSection(
                title = R.string.legal_title_escrow_payments,
                body = R.string.legal_body_escrow_payments
            )

            LegalSection(
                title = R.string.legal_title_location_privacy,
                body = R.string.legal_body_location_privacy
            )

            // GAP-008 AC5: the age policy, in the Terms a person accepts. The gate is server-side
            // and enforced; a policy someone is bound by but cannot read is not a policy.
            LegalSection(
                title = R.string.legal_title_age_policy,
                body = R.string.legal_body_age_policy
            )

            LegalSection(
                title = R.string.legal_title_your_rights,
                body = R.string.legal_body_your_rights
            )

            // LEGAL-001 (PRD 13.11): the liability disclaimer sits before the consent section, so the
            // thing directly above the Accept button is still the consent being given. PRD 13.11 also
            // says not to claim the disclaimer eliminates responsibility, which is why the body ends by
            // naming the unreviewed status rather than asserting a legal position as settled.
            LegalSection(
                title = R.string.legal_title_liability,
                body = R.string.legal_body_liability
            )

            LegalSection(
                title = R.string.legal_title_consent_here,
                body = R.string.legal_body_consent_here,
                bodyArg = policyVersion
            )

            if (consentState == PrivacyConsentState.RECORDED) {
                Text(
                    text = stringResource(R.string.acctdlg_agreement_recorded),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = SignalBlue
                )
            }
            if (consentMessage != null) {
                Text(
                    text = consentMessage,
                    fontSize = 12.sp,
                    color = if (consentState == PrivacyConsentState.FAILED) RedDanger else Slate600
                )
            }

            Button(
                onClick = if (consentState == PrivacyConsentState.RECORDED) onDismiss else onAccept,
                enabled = consentState != PrivacyConsentState.RECORDING,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                shape = RoundedCornerShape(8.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Slate900)
            ) {
                Text(
                    text = when (consentState) {
                        PrivacyConsentState.RECORDED -> "Done"
                        PrivacyConsentState.RECORDING -> "Recording…"
                        PrivacyConsentState.FAILED -> "Try Again"
                        PrivacyConsentState.IDLE -> "I Understand & Agree"
                    },
                    fontWeight = FontWeight.Bold
                )
            }

            HorizontalDivider(color = Slate200)

            // Requirement 50: this used to mint a shareable JSON file on the phone. It is now a REQUEST.
            // The old label is deliberately NOT quoted here: `DataBackupExportRemovalTest` asserts the
            // file does not contain that wording anywhere, comments included, so that the removal cannot
            // be undone by somebody restoring the string beside the button. The wording states what will
            // actually happen, in that order:
            // ask, we confirm it is you, then we send. A button that promises an immediate file and
            // delivers a 30-day process is the sort of mismatch that reads as a broken promise.
            Text(
                text = stringResource(R.string.acctdlg_data_access_intro),
                fontSize = 12.sp,
                color = Slate600
            )
            OutlinedButton(
                onClick = onRequestDataAccess,
                enabled = accessState != DataAccessRequestState.WORKING,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text(
                    text = when (accessState) {
                        DataAccessRequestState.WORKING -> "Sending your request…"
                        DataAccessRequestState.RECORDED -> "Request sent — ask again"
                        else -> "Ask for a copy of my information"
                    }
                )
            }
            accessMessage?.let { message ->
                Text(
                    text = message,
                    fontSize = 12.sp,
                    color = if (accessState == DataAccessRequestState.FAILED) RedDanger else Slate600
                )
            }
            // Requirement 50: the request has an id and a deadline, so both are shown. A reference the
            // person cannot see is a reference they cannot quote, and a deadline they cannot see is one
            // they cannot tell has been missed. Selectable so it can be copied rather than transcribed.
            val requestRef = accessRequestId
            if (accessState == DataAccessRequestState.RECORDED && !requestRef.isNullOrBlank()) {
                SelectionContainer {
                    Text(
                        text = stringResource(R.string.acctdlg_your_request_number_requestref),
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        color = Slate900
                    )
                }
            }

            // REM-098: the optional purpose, offered separately from the required consent.
            //
            // Two controls rather than one, because they do different things: "Withdraw my consent"
            // ends the lawful basis for the service, while stopping marketing only stops a category of
            // message. Before this, the sheet offered the first and not the second, so the only way to
            // stop marketing was to withdraw everything -- which is the bundling §7 forbids, arriving
            // through the interface rather than the server.
            TextButton(onClick = onStopMarketing, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = stringResource(R.string.consent_stop_marketing),
                    fontSize = 12.sp,
                    color = Slate600
                )
            }
            Text(
                text = stringResource(R.string.consent_stop_marketing_note),
                fontSize = 11.sp,
                color = Slate600
            )

            TextButton(onClick = onWithdraw, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.acctdlg_withdraw_my_consent), fontSize = 12.sp, color = Slate600)
            }
        }
    }
}

/**
 * `bodyArg` exists for section 5 only: it names the policy version the user is accepting, which is a
 * runtime value rather than copy. Passing it as a format argument keeps the sentence translatable —
 * the alternative was a Kotlin `$policyVersion` interpolation, which in a string resource would have
 * rendered the literal text "$policyVersion" to the user (caught before shipping).
 */
@Composable
private fun LegalSection(@StringRes title: Int, @StringRes body: Int, bodyArg: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(text = stringResource(title), fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
        Text(
            text = if (bodyArg == null) stringResource(body) else stringResource(body, bodyArg),
            fontSize = 12.sp,
            color = Slate600,
            lineHeight = 17.sp
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GuarantorFormSheet(
    onDismiss: () -> Unit,
    onSubmit: (List<GuarantorEntity>) -> Unit,
    viewModel: SkillsExchangeViewModel
) {
    // T5 / OBS-001: the district picker used to be a list of eight hardcoded names, duplicated from
    // three other pickers that each had a slightly different list. One source of truth now, and it
    // covers the whole country. `context` is read here because `allDistricts` parses an asset.
    val context = LocalContext.current

    // REM-054: this form used plain `remember` for six typed fields and four ID photos across two
    // steps, so a rotation emptied it -- and photographing an ID is the one workflow that makes people
    // rotate the phone. The state is now one saveable string; `GuarantorDraft` is the pure codec.
    var draftEncoded by rememberSaveable { mutableStateOf(GuarantorDraft.encode(GuarantorDraft.Draft())) }
    val draft = GuarantorDraft.decode(draftEncoded)
    // Writes go through one funnel so the codec is the only place the shape is known.
    fun updateDraft(next: GuarantorDraft.Draft) { draftEncoded = GuarantorDraft.encode(next) }

    var activePhotoTarget by remember { mutableStateOf<String?>(null) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        // A null uri means the picker was cancelled. Writing it through would erase an ID photo the
        // user had already chosen, which is a worse outcome than doing nothing.
        if (uri != null) {
            val value = uri.toString()
            val current = GuarantorDraft.decode(draftEncoded)
            val next = when (activePhotoTarget) {
                "g1_front" -> current.copy(first = current.first.copy(idFrontUri = value))
                "g1_back" -> current.copy(first = current.first.copy(idBackUri = value))
                "g2_front" -> current.copy(second = current.second.copy(idFrontUri = value))
                "g2_back" -> current.copy(second = current.second.copy(idBackUri = value))
                else -> current
            }
            updateDraft(next)
        }
        activePhotoTarget = null
    }

    val currentStep = draft.currentStep
    val current = if (currentStep == 1) draft.first else draft.second

    /**
     * REM-054: the only way this form mutates. Writing the whole draft back through the codec keeps one
     * source of truth, so a field added to the form cannot be silently left out of the saved bundle.
     */
    fun writeEntry(next: GuarantorDraft.Entry) {
        updateDraft(
            if (currentStep == 1) draft.copy(first = next) else draft.copy(second = next)
        )
    }
    val districts = remember { UgandaAdminUnits.allDistricts(context) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.65f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
                .navigationBarsPadding(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = stringResource(
                    if (currentStep == 1) R.string.acctdlg_guarantor_1_of_2 else R.string.acctdlg_guarantor_2_of_2
                ),
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 1.sp,
                color = SignalBlue
            )

            OutlinedTextField(
                value = current.fullName,
                onValueChange = { writeEntry(current.copy(fullName = it)) },
                label = { Text(stringResource(R.string.acctdlg_full_name)) },
                leadingIcon = { Icon(Icons.Default.Person, contentDescription = null, tint = SignalBlue, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                singleLine = true
            )

            OutlinedTextField(
                value = current.phoneNumber,
                onValueChange = { writeEntry(current.copy(phoneNumber = it)) },
                label = { Text(stringResource(R.string.acctdlg_phone_number)) },
                leadingIcon = { Icon(Icons.Default.Phone, contentDescription = null, tint = SignalBlue, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                singleLine = true
            )

            OutlinedTextField(
                value = current.relationship,
                onValueChange = { writeEntry(current.copy(relationship = it)) },
                label = { Text(stringResource(R.string.acctdlg_relationship_to_worker)) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                singleLine = true
            )

            Text(text = stringResource(R.string.acctdlg_district), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Slate700, modifier = Modifier.fillMaxWidth())
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                items(districts) { district ->
                    val isSelected = current.district == district
                    Surface(
                        color = if (isSelected) SignalBlue else Slate100,
                        contentColor = if (isSelected) Color.White else Slate700,
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.clickable {
                            writeEntry(current.copy(district = district))
                        }
                    ) {
                        Text(
                            text = district,
                            fontSize = 11.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PhotoPickerButton(
                    label = "ID Front",
                    hasPhoto = current.idFrontUri.isNotBlank(),
                    onClick = {
                        activePhotoTarget = if (currentStep == 1) "g1_front" else "g2_front"
                        photoPicker.launch("image/*")
                    }
                )
                PhotoPickerButton(
                    label = "ID Back",
                    hasPhoto = current.idBackUri.isNotBlank(),
                    onClick = {
                        activePhotoTarget = if (currentStep == 1) "g1_back" else "g2_back"
                        photoPicker.launch("image/*")
                    }
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (currentStep == 2) {
                    OutlinedButton(onClick = { updateDraft(draft.copy(currentStep = 1)) }, modifier = Modifier.weight(1f), shape = RoundedCornerShape(8.dp)) {
                        Text(stringResource(R.string.acctdlg_back))
                    }
                }
                OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f), shape = RoundedCornerShape(8.dp)) {
                    Text(stringResource(R.string.acctdlg_cancel))
                }
                Button(
                    onClick = {
                        if (currentStep == 1) {
                            updateDraft(draft.copy(currentStep = 2))
                        } else {
                            // C2-2 Fix #3 (F7): guarantor rows are filed under the AUTHENTICATED
                            // Firebase UID and nothing else — never the newest Room row. Fail closed
                            // when no authenticated identity exists (orphaned A7 dialog path); the
                            // demo placeholder is rejected by the resolver itself.
                            val workerId = viewModel.currentAuthenticatedUid() ?: return@Button
                            val entities = listOf(draft.first, draft.second).mapIndexed { index, entry ->
                                GuarantorEntity(
                                    id = "guarantor_${workerId}_${index + 1}",
                                    workerKycId = workerId,
                                    fullName = entry.fullName,
                                    phoneNumber = entry.phoneNumber,
                                    relationship = entry.relationship,
                                    district = entry.district,
                                    // Already strings: the draft stores the URI as text so the codec
                                    // can round-trip it through the saved bundle.
                                    idFrontStoragePath = entry.idFrontUri,
                                    idBackStoragePath = entry.idBackUri
                                )
                            }
                            viewModel.saveGuarantors(workerId, entities)
                            onSubmit(entities)
                        }
                    },
                    enabled = current.fullName.isNotBlank() && current.phoneNumber.isNotBlank() && current.relationship.isNotBlank() && current.district.isNotBlank(),
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                ) {
                    Text(if (currentStep == 1) "Next" else "Submit Application")
                }
            }
        }
    }
}

@Composable
private fun RowScope.PhotoPickerButton(label: String, hasPhoto: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(8.dp),
        color = if (hasPhoto) IndustrialEmeraldLight else MaterialTheme.colorScheme.surfaceVariant,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (hasPhoto) IndustrialEmerald else Slate300),
        modifier = Modifier.weight(1f)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                imageVector = Icons.Outlined.CameraAlt,
                contentDescription = label,
                tint = if (hasPhoto) IndustrialEmerald else Slate500,
                modifier = Modifier.size(20.dp)
            )
            Text(
                text = if (hasPhoto) "$label ✓" else label,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = if (hasPhoto) IndustrialEmeraldDark else Slate700
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QualificationEvidenceSheet(
    onDismiss: () -> Unit,
    onSubmit: (String, String?) -> Unit,
    viewModel: SkillsExchangeViewModel
) {
    var evidenceType by remember { mutableStateOf("CERTIFICATE") }
    var videoUrl by remember { mutableStateOf("") }
    var selectedImageUri by remember { mutableStateOf<Uri?>(null) }
    var isUploading by remember { mutableStateOf(false) }
    // AUDIT-R39: the certificate bytes have to be read from the picked URI somewhere, and this
    // composable is where the URI lives.
    val sheetContext = LocalContext.current

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        selectedImageUri = uri
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.65f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
                .navigationBarsPadding(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = stringResource(R.string.acctdlg_skill_qualification_evidence),
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 1.sp,
                color = SignalBlue
            )

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(
                    onClick = { evidenceType = "CERTIFICATE" },
                    shape = RoundedCornerShape(8.dp),
                    color = if (evidenceType == "CERTIFICATE") SignalBlue else Slate100,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = stringResource(R.string.acctdlg_certificate_photo),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (evidenceType == "CERTIFICATE") Color.White else Slate700,
                        modifier = Modifier.padding(vertical = 10.dp),
                        textAlign = TextAlign.Center
                    )
                }
                Surface(
                    onClick = { evidenceType = "VIDEO" },
                    shape = RoundedCornerShape(8.dp),
                    color = if (evidenceType == "VIDEO") SignalBlue else Slate100,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = stringResource(R.string.acctdlg_demo_video_link),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (evidenceType == "VIDEO") Color.White else Slate700,
                        modifier = Modifier.padding(vertical = 10.dp),
                        textAlign = TextAlign.Center
                    )
                }
            }

            if (evidenceType == "CERTIFICATE") {
                Surface(
                    onClick = { photoPicker.launch("image/*") },
                    shape = RoundedCornerShape(8.dp),
                    color = if (selectedImageUri != null) IndustrialEmeraldLight else MaterialTheme.colorScheme.surfaceVariant,
                    border = androidx.compose.foundation.BorderStroke(1.dp, if (selectedImageUri != null) IndustrialEmerald else Slate300),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.CameraAlt,
                            contentDescription = "Upload",
                            tint = if (selectedImageUri != null) IndustrialEmerald else Slate500,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = if (selectedImageUri != null) "Certificate Selected" else "Tap to Upload Certificate / Photo",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selectedImageUri != null) IndustrialEmeraldDark else Slate700
                        )
                    }
                }
            } else {
                OutlinedTextField(
                    value = videoUrl,
                    onValueChange = { videoUrl = it },
                    label = { Text(stringResource(R.string.acctdlg_video_demonstration_link)) },
                    placeholder = { Text("https://youtube.com/...") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp),
                    singleLine = true
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f), shape = RoundedCornerShape(8.dp), enabled = !isUploading) {
                    Text(stringResource(R.string.acctdlg_cancel))
                }
                Button(
                    onClick = {
                        isUploading = true
                        // AUDIT-R39: `fileBytes` was never passed, so the CERTIFICATE branch --
                        // which requires it -- always returned null and Submit could never
                        // finish. The picked URI was held in state and then ignored. Read the
                        // bytes here, where the URI is, and hand them to the ViewModel.
                        viewModel.uploadQualificationEvidence(
                            evidenceType = evidenceType,
                            fileBytes = if (evidenceType == "CERTIFICATE") {
                                selectedImageUri?.let { uri ->
                                    runCatching {
                                        sheetContext.contentResolver
                                            .openInputStream(uri)?.use { it.readBytes() }
                                    }.getOrNull()
                                }
                            } else {
                                null
                            },
                            videoUrl = if (evidenceType == "VIDEO") videoUrl else null,
                            onResult = { path ->
                                isUploading = false
                                if (path != null) {
                                    onSubmit(evidenceType, path)
                                }
                            }
                        )
                    },
                    enabled = !isUploading && (evidenceType == "VIDEO" && videoUrl.isNotBlank() || evidenceType == "CERTIFICATE" && selectedImageUri != null),
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                ) {
                    Text(if (isUploading) "Uploading..." else "Submit Evidence")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChangesRequiredView(
    feedbackReason: String,
    onUpdateDocuments: () -> Unit,
    onSwitchToClientMode: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Surface(
            shape = CircleShape,
            color = AmberUrgentLight,
            border = androidx.compose.foundation.BorderStroke(2.dp, AmberUrgent),
            modifier = Modifier.size(64.dp)
        ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                Icon(
                    imageVector = Icons.Default.WarningAmber,
                    contentDescription = "Changes Required",
                    tint = AmberUrgent,
                    modifier = Modifier.size(32.dp)
                )
            }
        }

        Text(
            text = stringResource(R.string.acctdlg_changes_required),
            fontSize = 16.sp,
            fontWeight = FontWeight.ExtraBold,
            color = AmberUrgent,
            letterSpacing = 0.5.sp
        )

        Surface(
            shape = RoundedCornerShape(8.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
            border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.acctdlg_admin_feedback),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Slate500,
                    letterSpacing = 0.5.sp
                )
                Text(
                    text = feedbackReason,
                    fontSize = 13.sp,
                    color = Slate800,
                    lineHeight = 18.sp
                )
            }
        }

        Surface(
            shape = RoundedCornerShape(8.dp),
            color = Color(0xFFFFFBEB),
            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFF9800)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.acctdlg_need_help),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFFE65100),
                    letterSpacing = 0.5.sp
                )
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Default.Phone, contentDescription = null, tint = Color(0xFFE65100), modifier = Modifier.size(14.dp))
                    Text("+256 700 000 000", fontSize = 12.sp, color = Slate800, fontWeight = FontWeight.Medium)
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Default.Shield, contentDescription = null, tint = Color(0xFFE65100), modifier = Modifier.size(14.dp))
                    Text(stringResource(R.string.acctdlg_whatsapp_support_available), fontSize = 12.sp, color = Slate800, fontWeight = FontWeight.Medium)
                }
            }
        }

        Button(
            onClick = onUpdateDocuments,
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
            shape = RoundedCornerShape(8.dp),
            colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
        ) {
            Icon(imageVector = Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text(stringResource(R.string.acctdlg_update_documents), fontSize = 14.sp, fontWeight = FontWeight.Bold)
        }

        OutlinedButton(
            onClick = onSwitchToClientMode,
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(8.dp)
        ) {
            Text(stringResource(R.string.acctdlg_switch_to_client_mode), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

data class TrainingModule(
    val id: String,
    val title: String,
    val description: String,
    val videoUrl: String,
    val durationMinutes: Int
)

@Composable
fun WorkerTrainingScreen(
    training: com.example.data.db.WorkerTrainingEntity?,
    serverStatus: WorkerTrainingStatus = WorkerTrainingStatus.UNCONFIRMED,
    serverReviewStatus: com.example.data.remote.WorkerTrainingReviewStatus =
        com.example.data.remote.WorkerTrainingReviewStatus.UNCONFIRMED,
    reviewFeedback: String? = null,
    reviewRequestOutcome: com.example.data.remote.TrainingReviewRequestOutcome =
        com.example.data.remote.TrainingReviewRequestOutcome.IDLE,
    onStartTraining: () -> Unit,
    onCompleteModule: (String, Int) -> Unit,
    onRefreshTrainingStatus: () -> Unit,
    onRequestTrainingReview: () -> Unit,
    onSwitchToClientMode: () -> Unit,
    modifier: Modifier = Modifier
) {
    val modules = remember {
        listOf(
            TrainingModule("platform_rules", "Platform Rules", "Learn community guidelines, trust standards, and worker conduct expectations.", "https://training.skillsexchange.app/videos/platform_rules", 45),
            TrainingModule("escrow_guidelines", "Escrow & Payment Guidelines", "Understand escrow locking, fund release conditions, and dispute resolution.", "https://training.skillsexchange.app/videos/escrow", 30),
            TrainingModule("customer_etiquette", "Customer Etiquette & Safety", "Best practices for professional conduct, doorstep safety, and emergency protocols.", "https://training.skillsexchange.app/videos/etiquette", 25)
        )
    }

    val hasLocalStudyNotes = (training?.startedAt ?: 0) > 0 ||
        !training?.completedModulesCsv.isNullOrBlank()
    val status = when {
        serverStatus == WorkerTrainingStatus.COMPLETED -> "COMPLETED"
        serverStatus == WorkerTrainingStatus.IN_PROGRESS || hasLocalStudyNotes -> "IN_PROGRESS"
        serverStatus == WorkerTrainingStatus.UNCONFIRMED -> "UNCONFIRMED"
        else -> "NOT_STARTED"
    }
    val completedModules = training?.completedModulesCsv?.split(",")?.filter { id -> modules.any { it.id == id } }?.toSet() ?: emptySet()
    val allLocalNotesMarked = completedModules.containsAll(modules.map { it.id })
    val requestInFlight = reviewRequestOutcome == com.example.data.remote.TrainingReviewRequestOutcome.SUBMITTING

    Column(
        modifier = modifier
            .fillMaxSize()
            // OBS-009: this screen shares the Scaffold that owns the `+` FAB, which is drawn over the
            // content. Without bottom clearance the last training module sits under the button.
            .padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 88.dp)
            .verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Surface(
            shape = CircleShape,
            color = SignalBlueLight,
            border = androidx.compose.foundation.BorderStroke(2.dp, SignalBlue),
            modifier = Modifier.size(64.dp)
        ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                Icon(
                    imageVector = Icons.Default.Policy,
                    contentDescription = "Training",
                    tint = SignalBlue,
                    modifier = Modifier.size(32.dp)
                )
            }
        }

        Text(
            text = stringResource(R.string.acctdlg_worker_training_program),
            fontSize = 16.sp,
            fontWeight = FontWeight.ExtraBold,
            color = SignalBlue,
            letterSpacing = 0.5.sp
        )

        // REG-001 (PRD 13.2): the applicant is told the UGX 20,000 registration fee here, before any of
        // the training below, because it is money they have to prepare. This is the whole requirement --
        // TASKS.md recorded it as COMPLETED with "documentation-only; no code changed", which meant the
        // fee existed in the PRD and nowhere a worker would ever see it. No payment is collected and no
        // breakdown is stated: the PRD leaves both open, and the body text says so rather than implying
        // the fee is already handled.
        Surface(
            shape = RoundedCornerShape(8.dp),
            color = MaterialTheme.colorScheme.secondaryContainer,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = stringResource(R.string.worker_registration_fee_title),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = stringResource(R.string.worker_registration_fee_body),
                    fontSize = 12.sp
                )
            }
        }

        Surface(
            shape = RoundedCornerShape(8.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
            border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = stringResource(R.string.acctdlg_2_3_day_rule_training),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate800
                )
                Text(
                    text = stringResource(R.string.acctdlg_complete_all_modules_to_activate_your),
                    fontSize = 11.sp,
                    color = Slate600,
                    lineHeight = 16.sp
                )
            }
        }

        Text(stringResource(R.string.training_local_notes_only), fontSize = 11.sp, color = Slate600)
        OutlinedButton(onClick = onRefreshTrainingStatus, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.training_check_server_status))
        }
        if (serverStatus == WorkerTrainingStatus.UNCONFIRMED) {
            Text(stringResource(R.string.training_status_unconfirmed), color = Slate600)
        }
        val requestOutcomeMessage = when (reviewRequestOutcome) {
            com.example.data.remote.TrainingReviewRequestOutcome.SUBMITTED -> R.string.training_review_request_sent
            com.example.data.remote.TrainingReviewRequestOutcome.ALREADY_PENDING -> R.string.training_review_already_pending
            com.example.data.remote.TrainingReviewRequestOutcome.FAILED_UNAUTHENTICATED -> R.string.training_review_auth_required
            com.example.data.remote.TrainingReviewRequestOutcome.FAILED_PREREQUISITE -> R.string.training_review_kyc_required
            com.example.data.remote.TrainingReviewRequestOutcome.FAILED_NETWORK -> R.string.training_review_unconfirmed
            com.example.data.remote.TrainingReviewRequestOutcome.FAILED_SERVER -> R.string.training_review_failed
            com.example.data.remote.TrainingReviewRequestOutcome.FAILED_ACCOUNT_CHANGED -> R.string.training_review_account_changed
            else -> null
        }
        requestOutcomeMessage?.let { Text(stringResource(it), color = Slate600) }

        when (status) {
            "UNCONFIRMED" -> Unit
            "COMPLETED" -> {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFFE8F5E9),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF4CAF50)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color(0xFF4CAF50), modifier = Modifier.size(24.dp))
                        Column {
                            Text(stringResource(R.string.acctdlg_training_completed), fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color(0xFF2E7D32))
                            Text(stringResource(R.string.acctdlg_your_account_is_eligible_for_admin), fontSize = 11.sp, color = Color(0xFF388E3C))
                        }
                    }
                }
            }
            "IN_PROGRESS" -> {
                Text(
                    text = stringResource(R.string.acctdlg_training_progress),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate800,
                    modifier = Modifier.fillMaxWidth()
                )

                modules.forEachIndexed { index, module ->
                    val isCompleted = completedModules.contains(module.id)
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (isCompleted) Color(0xFFE8F5E9) else MaterialTheme.colorScheme.surfaceVariant,
                        border = androidx.compose.foundation.BorderStroke(1.dp, if (isCompleted) Color(0xFF4CAF50) else Slate200),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(28.dp)
                                    .background(
                                        if (isCompleted) Color(0xFF4CAF50) else Slate200,
                                        CircleShape
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                if (isCompleted) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                } else {
                                    Text(stringResource(R.string.acctdlg_index_1), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(module.title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Slate800)
                                Text(module.description, fontSize = 10.sp, color = Slate500, lineHeight = 14.sp)
                                Text(stringResource(R.string.acctdlg_module_durationminutes_min), fontSize = 10.sp, color = Slate500, fontWeight = FontWeight.Medium)
                            }
                            if (!isCompleted) {
                                OutlinedButton(
                                    onClick = { onCompleteModule(module.id, index + 1) },
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Text(stringResource(R.string.training_mark_studied), fontSize = 10.sp)
                                }
                            }
                        }
                    }
                }

                when (serverReviewStatus) {
                    com.example.data.remote.WorkerTrainingReviewStatus.PENDING_REVIEW ->
                        Text(stringResource(R.string.training_review_pending), color = Slate600)
                    com.example.data.remote.WorkerTrainingReviewStatus.CHANGES_REQUIRED -> {
                        Text(stringResource(R.string.training_review_changes_required), color = Slate600)
                        reviewFeedback?.let { Text(it, color = Slate600, fontSize = 12.sp) }
                    }
                    com.example.data.remote.WorkerTrainingReviewStatus.APPROVED ->
                        Text(stringResource(R.string.training_status_unconfirmed), color = Slate600)
                    else -> Unit
                }

                if (allLocalNotesMarked && serverReviewStatus != com.example.data.remote.WorkerTrainingReviewStatus.PENDING_REVIEW &&
                    serverReviewStatus != com.example.data.remote.WorkerTrainingReviewStatus.APPROVED) {
                    Button(
                        onClick = onRequestTrainingReview,
                        enabled = !requestInFlight,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                    ) {
                        if (requestInFlight) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            Spacer(modifier = Modifier.width(8.dp))
                        }
                        Text(stringResource(if (requestInFlight) R.string.training_review_sending else R.string.training_request_review))
                    }
                }
            }
            else -> {
                Button(
                    onClick = onStartTraining,
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    shape = RoundedCornerShape(8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                ) {
                    Text(stringResource(R.string.training_start_local_study), fontSize = 14.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        OutlinedButton(
            onClick = onSwitchToClientMode,
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(8.dp)
        ) {
            Text(stringResource(R.string.acctdlg_switch_to_client_mode), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}
