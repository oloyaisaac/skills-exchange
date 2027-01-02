package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.CallableContracts
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import kotlinx.coroutines.tasks.await

/** Read-only operational evidence. No retry/send button: an unknown delivery must not be sent again. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminSmsMessagingSheet(
    isOpen: Boolean,
    accountUid: String?,
    canReadAudit: Boolean,
    onDismiss: () -> Unit
) {
    if (!isOpen) return
    var refresh by remember(accountUid) { mutableStateOf(0) }
    var overview by remember(accountUid, canReadAudit) { mutableStateOf<Map<*, *>?>(null) }
    var loading by remember(accountUid, canReadAudit) { mutableStateOf(false) }
    var failed by remember(accountUid, canReadAudit) { mutableStateOf(false) }

    LaunchedEffect(accountUid, canReadAudit, refresh) {
        overview = null
        failed = false
        if (!canReadAudit || accountUid == null) return@LaunchedEffect
        loading = true
        try {
            val result = FirebaseFunctions.getInstance().getHttpsCallable("getSmsMessagingOverview")
                .call(CallableContracts.payload("getSmsMessagingOverview")).await()
            if (FirebaseAuth.getInstance().currentUser?.uid == accountUid) {
                overview = result.data as? Map<*, *>
                failed = overview == null
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            failed = true
        } finally {
            loading = false
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(stringResource(R.string.sms_operations_title))
            Text(stringResource(R.string.sms_operations_evidence))
            when {
                !canReadAudit -> Text(stringResource(R.string.sms_operations_locked))
                loading -> Text(stringResource(R.string.app_loading))
                failed -> Text(stringResource(R.string.sms_operations_unavailable))
                overview != null -> {
                    val data = overview!!
                    val wallet = data["wallet"] as? Map<*, *>
                    val configuration = data["configuration"] as? Map<*, *>
                    Text(stringResource(R.string.sms_operations_configuration,
                        data["configured"].toString(), configuration?.get("faults").toString()))
                    Text(stringResource(R.string.sms_operations_wallet,
                        wallet?.get("level").toString(), wallet?.get("balance")?.toString() ?: "—"))
                    val budget = data["budgetControls"] as? Map<*, *>
                    Text(stringResource(R.string.sms_operations_spend, data["monthSpendUgx"].toString(),
                        budget?.get("monthHeldUgx")?.toString() ?: "—"))
                    if (budget?.get("spendingCircuitOpen") == true) {
                        Text(stringResource(R.string.sms_operations_circuit_open))
                    }
                    if (data["emergencyBudgetExempt"] == false && budget != null) {
                        Text(stringResource(R.string.sms_operations_emergency_budget))
                    } else {
                        // Older servers do not enforce the new policy. Never present our current
                        // explanatory copy as proof that an older deployment applies these caps.
                        Text(stringResource(R.string.sms_operations_unavailable))
                    }
                    Text(stringResource(R.string.sms_operations_sample, data["sampleLimit"].toString()))
                    val messages = (data["recentMessages"] as? List<*>)?.mapNotNull { it as? Map<*, *> }.orEmpty()
                    if (messages.isEmpty()) Text(stringResource(R.string.sms_operations_no_sample))
                    messages.forEach { row ->
                        // IDs and state only. Never render a message body, destination or credentials.
                        Text(stringResource(R.string.sms_operations_message,
                            (row["sourceEventId"]?.toString() ?: "—") + " / " + row["id"].toString(), row["providerMessageId"]?.toString() ?: "—",
                            row["status"].toString(), row["failureKind"]?.toString() ?: "—",
                            row["sandbox"].toString()))
                    }
                    if (data["alertsAvailable"] != true) {
                        Text(stringResource(R.string.sms_operations_alerts_unavailable))
                    } else {
                        val alerts = (data["alerts"] as? List<*>)?.mapNotNull { it as? Map<*, *> }.orEmpty()
                        alerts.forEach { alert ->
                            Text(stringResource(R.string.sms_operations_alert,
                                listOfNotNull(alert["kind"] as? String, alert["severity"] as? String,
                                    (alert["reason"] as? String)?.takeIf { reason -> reason in setOf(
                                        "monthly_budget_exhausted", "wallet_below_minimum", "daily_cap", "worker_cap",
                                        "recipient_cap", "client_cap", "job_cap", "sms_budget_at_least_80_percent",
                                        "provider_cost_exceeded_reservation", "sms_spending_circuit_open") }).joinToString(" / "), alert["id"].toString()))
                        }
                    }
                }
            }
            OutlinedButton(onClick = { refresh++ }, enabled = canReadAudit && !loading) {
                Text(stringResource(R.string.sms_operations_refresh))
            }
        }
    }
}
