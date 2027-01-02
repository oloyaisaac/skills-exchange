package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.CallableContracts
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/** Server-confirmed preference, scoped to the account that opened the control. */
@Composable
fun SmsPreferenceCard(accountUid: String?) {
    var refresh by remember(accountUid) { mutableStateOf(0) }
    var enabled by remember(accountUid) { mutableStateOf<Boolean?>(null) }
    var providerSuppressed by remember(accountUid) { mutableStateOf(false) }
    var busy by remember(accountUid) { mutableStateOf(false) }
    var failed by remember(accountUid) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    suspend fun syncPreference(next: Boolean? = null) {
        val uid = accountUid ?: return
        if (FirebaseAuth.getInstance().currentUser?.uid != uid) return
        busy = true
        failed = false
        try {
            val result = FirebaseFunctions.getInstance().getHttpsCallable("updateMySmsPreference").call(
                CallableContracts.payload("updateMySmsPreference", "sessionUid" to uid, "enabled" to next)
            ).await().data as? Map<*, *> ?: error("Missing preference response")
            if (FirebaseAuth.getInstance().currentUser?.uid != uid) return
            val confirmed = result["enabled"] as? Boolean ?: error("Missing preference state")
            val blocked = result["providerSuppressed"] as? Boolean ?: error("Missing suppression state")
            enabled = confirmed
            providerSuppressed = blocked
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            if (FirebaseAuth.getInstance().currentUser?.uid == uid) failed = true
        } finally {
            busy = false
        }
    }

    LaunchedEffect(accountUid, refresh) { syncPreference() }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(stringResource(R.string.sms_preference_title))
        Text(stringResource(R.string.sms_preference_scope))
        if (providerSuppressed) Text(stringResource(R.string.sms_preference_provider_block))
        if (failed) Text(stringResource(R.string.sms_preference_failure))
        Row {
            Switch(
                checked = enabled == true,
                enabled = !busy && enabled != null && accountUid != null,
                onCheckedChange = { next -> scope.launch { syncPreference(next) } }
            )
            Text(stringResource(if (busy) R.string.app_loading else if (enabled == null) R.string.sms_preference_unknown else if (enabled == true) R.string.sms_preference_on else R.string.sms_preference_off))
        }
        OutlinedButton(onClick = { refresh++ }, enabled = !busy && accountUid != null) {
            Text(stringResource(R.string.sms_operations_refresh))
        }
    }
}
