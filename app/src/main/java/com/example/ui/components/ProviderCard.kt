package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.db.ServiceProviderEntity
import com.example.data.remote.WorkerPerformanceCardState
import com.example.ui.theme.AmberUrgent
import com.example.ui.theme.SignalBlue
import com.example.util.CurrencyRegion

/**
 * Shared directory card. Its nine canonical facts are rendered by [ProviderCardCanonicalFields]; fields
 * without a trusted/current source are visibly unavailable rather than copied from legacy catalogue
 * columns such as `rating`, `completedJobsCount`, `distanceMiles` or `isVerifiedResident`.
 */
@Composable
fun ProviderCard(
    provider: ServiceProviderEntity,
    onViewProfile: (ServiceProviderEntity) -> Unit,
    onQuickRequest: (ServiceProviderEntity) -> Unit,
    activeRegion: CurrencyRegion = CurrencyRegion.currentRegion,
    isAuthenticated: Boolean = false,
    onTriggerAuth: (String) -> Unit = {},
    performanceState: WorkerPerformanceCardState? = null,
    onRetryPerformance: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(8.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface,
            contentColor = MaterialTheme.colorScheme.onSurface
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ProviderCardCanonicalFields(
                provider = provider,
                performanceState = performanceState,
                activeRegion = activeRegion,
                onRetryPerformance = onRetryPerformance
            )

            HorizontalDivider(color = MaterialTheme.colorScheme.outline)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                OutlinedButton(
                    onClick = { onViewProfile(provider) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(6.dp),
                    contentPadding = PaddingValues(vertical = 7.dp)
                ) {
                    Text(
                        text = stringResource(R.string.providercard_trust_profile),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                Button(
                    onClick = {
                        if (isAuthenticated) onQuickRequest(provider)
                        else onTriggerAuth("hire_${provider.id}")
                    },
                    modifier = Modifier.weight(1.2f),
                    shape = RoundedCornerShape(6.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isAuthenticated) SignalBlue else AmberUrgent
                    ),
                    contentPadding = PaddingValues(vertical = 7.dp)
                ) {
                    androidx.compose.material3.Icon(
                        imageVector = if (isAuthenticated) Icons.Default.Send else Icons.Default.Lock,
                        contentDescription = null,
                        modifier = Modifier
                            .size(14.dp)
                            .padding(end = 4.dp)
                    )
                    Text(
                        text = if (isAuthenticated) stringResource(R.string.provider_card_request_job)
                            else stringResource(R.string.provider_card_sign_in_to_hire),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}
