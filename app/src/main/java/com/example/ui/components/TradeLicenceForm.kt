package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.font.FontWeight
import com.example.R
import com.example.data.remote.TradeLicensing

/**
 * GAP-010: the licence half of identity verification.
 *
 * WHY THIS IS ITS OWN FILE. It began inside IdentityVerificationSheet, where its `remember` states
 * were placed in a DIFFERENT composable three functions above -- the sheet read references that did
 * not resolve in its scope, and nothing local could see it; the Android build found it twenty-five
 * minutes later. This form now depends on nothing but Material and `TradeLicensing.kt`, so
 * kotlin-check compiles it on every run and that class of mistake fails in seconds.
 *
 * A LICENCE IS PER TRADE. The trade is a chip choice, not a text field: a typed trade that matched
 * no served trade would submit a reference no gate could ever use, and the person would be told
 * "submitted" about a licence that blocks nothing.
 *
 * This form asks for a REFERENCE and says so. Nothing compares that number against the issuing
 * authority -- the server records it for review and refuses to pretend it is verified. The wording
 * below is deliberately "we record this", never "you are licensed".
 */
@Composable
fun TradeLicenceForm(
    onSubmitLicence: (trade: String, reference: String) -> Unit,
    isSubmitting: Boolean,
    message: String?,
    isError: Boolean,
    onDismissMessage: () -> Unit,
    modifier: Modifier = Modifier
) {
    // Which trade this licence is for, and the reference held so far.
    var tradeInput by remember { mutableStateOf<String?>(null) }
    var referenceInput by remember { mutableStateOf("") }

    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = stringResource(R.string.licence_section_title),
            style = MaterialTheme.typography.titleSmall
        )
        Text(
            // The claim the platform can actually make. Saying "verified" here would be the false
            // assurance this whole section exists to avoid.
            text = stringResource(
                R.string.licence_section_body,
                TradeLicensing.REGULATED_TRADES.joinToString(", ")
            ),
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.padding(top = 2.dp, bottom = 6.dp)
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            for (trade in TradeLicensing.REGULATED_TRADES) {
                FilterChip(
                    selected = tradeInput == trade,
                    onClick = { tradeInput = trade },
                    label = { Text(trade) }
                )
            }
        }
        // The field and button appear only once a trade is chosen, because a reference without a
        // trade is not a submission the server can accept -- it could not know which licence to
        // check it against.
        val selected = tradeInput
        if (selected != null) {
            OutlinedTextField(
                value = referenceInput,
                onValueChange = { referenceInput = it },
                label = { Text(stringResource(R.string.licence_reference_label, selected)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedButton(
                onClick = { onSubmitLicence(selected, referenceInput.trim()) },
                // The server refuses fewer than four characters anyway. Disabling the button means
                // the person is not sent a rejection for something the form could already see.
                enabled = !isSubmitting && referenceInput.trim().length >= 4,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp)
            ) {
                Text(
                    stringResource(
                        if (isSubmitting) R.string.licence_submitting else R.string.licence_submit
                    )
                )
            }
        }
        if (message != null) {
            // The server's sentence, verbatim -- never recomposed here, because the server is what
            // knows whether the reference was recorded or refused.
            LicenceMessageBox(message, isError)
            TextButton(onClick = onDismissMessage) {
                Text(stringResource(R.string.licence_dismiss))
            }
        }
    }
}

@Composable
private fun LicenceMessageBox(message: String, isError: Boolean) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Text(
            text = message,
            fontSize = 11.sp,
            fontWeight = if (isError) FontWeight.SemiBold else FontWeight.Normal,
            modifier = Modifier.fillMaxWidth().padding(12.dp)
        )
    }
}
