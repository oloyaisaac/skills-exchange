package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.SignalBlue
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate900

/**
 * Filter entry point for discovery.
 *
 * Distance, selectable verification, availability, reputation, completion and price filters remain
 * intentionally disabled until the app has current public evidence for those facts. The Room feed still
 * applies a legacy cached-KYC gate and cached-district match; neither is current proof, and a listed
 * provider is not thereby verified or guaranteed nearby.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrowseFilterSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = stringResource(R.string.filter_sheet_title),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.8.sp,
                color = Slate500
            )
            Text(
                text = stringResource(R.string.filter_live_evidence_unavailable_title),
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            Text(
                text = stringResource(R.string.filter_live_evidence_unavailable_body),
                fontSize = 13.sp,
                color = Slate500
            )
            Button(
                onClick = onDismiss,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(6.dp),
                colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
            ) {
                Text(stringResource(R.string.common_close), fontWeight = FontWeight.Bold)
            }
        }
    }
}
