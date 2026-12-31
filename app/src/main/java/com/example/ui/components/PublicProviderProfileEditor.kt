package com.example.ui.components

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.db.ServiceTaxonomyCatalog
import com.example.data.remote.MyPublicProviderProfileState
import com.example.data.remote.PublicProviderProfileDraft
import com.example.data.remote.PublicProviderPhotoUploadState
import com.example.data.remote.PublicProviderServiceOfferDraft
import com.example.util.Money

private data class EditablePublicOffer(
    val serviceId: String,
    val priceText: String,
    val priceUnit: String?
)

@Composable
fun PublicProviderProfileEditorDialog(
    state: MyPublicProviderProfileState,
    suggestedDisplayName: String,
    onRetry: () -> Unit,
    onSave: (PublicProviderProfileDraft) -> Unit,
    photoUploadState: PublicProviderPhotoUploadState,
    onUploadPhoto: (Uri) -> Unit,
    onDismiss: () -> Unit
) {
    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let(onUploadPhoto)
    }
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.ArrowBack, contentDescription = stringResource(R.string.public_provider_back))
                    }
                    Column {
                        Text(stringResource(R.string.public_provider_editor_title), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text(stringResource(R.string.public_provider_editor_subtitle), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                androidx.compose.material3.HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                when (state) {
                    MyPublicProviderProfileState.Idle,
                    MyPublicProviderProfileState.Loading -> Column(
                        Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        CircularProgressIndicator()
                        Text(stringResource(R.string.public_provider_editor_loading), modifier = Modifier.padding(top = 10.dp), fontSize = 12.sp)
                    }
                    is MyPublicProviderProfileState.Unavailable -> {
                        val retainedDraft = state.draft
                        if (retainedDraft == null) {
                            Column(
                                Modifier.fillMaxSize().padding(24.dp),
                                verticalArrangement = Arrangement.Center,
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text(state.message, color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
                                Button(onClick = onRetry, modifier = Modifier.padding(top = 12.dp)) {
                                    Text(stringResource(R.string.public_provider_retry))
                                }
                            }
                        } else {
                            PublicProviderProfileEditorForm(
                                savedDraft = retainedDraft,
                                suggestedDisplayName = suggestedDisplayName,
                                saving = false,
                                successMessage = null,
                                failureMessage = state.message,
                                onSave = onSave,
                                photoUploadState = photoUploadState,
                                onPickPhoto = { photoPicker.launch("image/*") }
                            )
                        }
                    }
                    is MyPublicProviderProfileState.Loaded -> PublicProviderProfileEditorForm(
                        savedDraft = state.draft,
                        suggestedDisplayName = suggestedDisplayName,
                        saving = false,
                        successMessage = null,
                        onSave = onSave,
                        photoUploadState = photoUploadState,
                        onPickPhoto = { photoPicker.launch("image/*") }
                    )
                    is MyPublicProviderProfileState.Saving -> PublicProviderProfileEditorForm(
                        savedDraft = state.draft,
                        suggestedDisplayName = suggestedDisplayName,
                        saving = true,
                        successMessage = null,
                        onSave = onSave,
                        photoUploadState = photoUploadState,
                        onPickPhoto = { photoPicker.launch("image/*") }
                    )
                    is MyPublicProviderProfileState.Saved -> PublicProviderProfileEditorForm(
                        savedDraft = state.draft,
                        suggestedDisplayName = suggestedDisplayName,
                        saving = false,
                        successMessage = if (state.draft.published) stringResource(R.string.public_provider_saved_published)
                        else stringResource(R.string.public_provider_saved_draft),
                        onSave = onSave,
                        photoUploadState = photoUploadState,
                        onPickPhoto = { photoPicker.launch("image/*") }
                    )
                }
            }
        }
    }
}

@Composable
private fun PublicProviderProfileEditorForm(
    savedDraft: PublicProviderProfileDraft?,
    suggestedDisplayName: String,
    saving: Boolean,
    successMessage: String?,
    failureMessage: String? = null,
    onSave: (PublicProviderProfileDraft) -> Unit,
    photoUploadState: PublicProviderPhotoUploadState,
    onPickPhoto: () -> Unit
) {
    val initialCategory = savedDraft?.category ?: ServiceTaxonomyCatalog.categories.firstOrNull().orEmpty()
    var displayName by remember(savedDraft, suggestedDisplayName) { mutableStateOf(savedDraft?.displayName ?: suggestedDisplayName) }
    var category by remember(savedDraft) { mutableStateOf(initialCategory) }
    var tagline by remember(savedDraft) { mutableStateOf(savedDraft?.tagline.orEmpty()) }
    var bio by remember(savedDraft) { mutableStateOf(savedDraft?.bio.orEmpty()) }
    var serviceAreaText by remember(savedDraft) { mutableStateOf(savedDraft?.serviceArea?.joinToString(", ").orEmpty()) }
    var showApproximateDistance by remember(savedDraft) { mutableStateOf(savedDraft?.showApproximateDistance ?: false) }
    var showApproximateMapLocation by remember(savedDraft) { mutableStateOf(savedDraft?.showApproximateMapLocation ?: false) }
    var photoStoragePath by remember(savedDraft) { mutableStateOf(savedDraft?.photoStoragePath) }
    var publishPhoto by remember(savedDraft) { mutableStateOf(savedDraft?.publishPhoto ?: false) }
    var publish by remember(savedDraft) { mutableStateOf(savedDraft?.published ?: false) }
    LaunchedEffect(photoUploadState.uploadedPath) {
        photoUploadState.uploadedPath?.let {
            photoStoragePath = it
            publishPhoto = false
        }
    }
    var serviceSearch by rememberSaveable { mutableStateOf("") }
    var selectedOfferIdForUnit by remember { mutableStateOf<String?>(null) }
    var validationMessage by remember { mutableStateOf<String?>(null) }
    val offers = remember(savedDraft) {
        mutableStateListOf<EditablePublicOffer>().apply {
            savedDraft?.services.orEmpty().forEach { offer ->
                val priceText = offer.priceMinor?.let { (it / Money.MINOR_UNITS_PER_UNIT).toString() }.orEmpty()
                add(EditablePublicOffer(offer.serviceId, priceText, offer.priceUnit))
            }
        }
    }
    val allServices = remember(category, serviceSearch) {
        ServiceTaxonomyCatalog.services.filter { service ->
            service.category == category && (serviceSearch.isBlank() || service.name.contains(serviceSearch.trim(), ignoreCase = true) || service.skillFamily.contains(serviceSearch.trim(), ignoreCase = true))
        }
    }
        val isSaving = saving || photoUploadState.isUploading
    val nameRequiredMessage = stringResource(R.string.public_provider_editor_name_required)
    val areaRequiredMessage = stringResource(R.string.public_provider_editor_area_required)
    val serviceRequiredMessage = stringResource(R.string.public_provider_editor_service_required)
    val invalidPriceMessage = stringResource(R.string.public_provider_editor_price_invalid)
    val requiredFieldsMessage = stringResource(R.string.public_provider_editor_required_fields)
    val areaInvalidMessage = stringResource(R.string.public_provider_editor_area_invalid)

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(11.dp)
    ) {
        if (!successMessage.isNullOrBlank()) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                Text(successMessage, Modifier.fillMaxWidth().padding(12.dp), color = MaterialTheme.colorScheme.onSecondaryContainer, fontSize = 12.sp)
            }
        }
        if (!failureMessage.isNullOrBlank()) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                Text(failureMessage, Modifier.fillMaxWidth().padding(12.dp), color = MaterialTheme.colorScheme.onErrorContainer, fontSize = 12.sp)
            }
        }
        Text(stringResource(R.string.public_provider_editor_public_fields_note), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedTextField(
            value = displayName,
            onValueChange = { displayName = it.take(100); validationMessage = null },
            label = { Text(stringResource(R.string.public_provider_editor_name)) },
            singleLine = true,
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth()
        )
        Text(stringResource(R.string.public_provider_editor_category), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        Text(stringResource(R.string.public_provider_editor_category_help), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            ServiceTaxonomyCatalog.categories.forEach { option ->
                FilterChip(
                    selected = category == option,
                    onClick = {
                        if (!isSaving && category != option) {
                            category = option
                            validationMessage = null
                            offers.removeAll { offer ->
                                ServiceTaxonomyCatalog.services.firstOrNull { it.id == offer.serviceId }?.category != option
                            }
                        }
                    },
                    enabled = !isSaving,
                    label = { Text(option) }
                )
            }
        }
        OutlinedTextField(
            value = tagline,
            onValueChange = { tagline = it.take(160); validationMessage = null },
            label = { Text(stringResource(R.string.public_provider_editor_tagline)) },
            supportingText = { Text(stringResource(R.string.public_provider_editor_tagline_limit), fontSize = 10.sp) },
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = bio,
            onValueChange = { bio = it.take(1_000); validationMessage = null },
            label = { Text(stringResource(R.string.public_provider_editor_bio)) },
            supportingText = { Text(stringResource(R.string.public_provider_editor_bio_limit), fontSize = 10.sp) },
            minLines = 3,
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = serviceAreaText,
            onValueChange = { serviceAreaText = it.take(8 * 80); validationMessage = null },
            label = { Text(stringResource(R.string.public_provider_editor_service_area)) },
            supportingText = { Text(stringResource(R.string.public_provider_editor_service_area_help), fontSize = 10.sp) },
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth()
        )

        Text(stringResource(R.string.public_provider_editor_services), fontSize = 14.sp, fontWeight = FontWeight.Bold)
        Text(stringResource(R.string.public_provider_editor_services_help), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedTextField(
            value = serviceSearch,
            onValueChange = { serviceSearch = it },
            label = { Text(stringResource(R.string.public_provider_editor_service_search)) },
            singleLine = true,
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth()
        )
        Column(
            Modifier.fillMaxWidth().heightIn(max = 190.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            allServices.forEach { service ->
                val selected = offers.any { it.serviceId == service.id }
                TextButton(
                    onClick = {
                        validationMessage = null
                        if (selected) offers.removeAll { it.serviceId == service.id }
                        else if (offers.size < 10) offers.add(EditablePublicOffer(service.id, "", null))
                        else validationMessage = "Choose no more than 10 services."
                    },
                    enabled = !isSaving,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (selected) "✓ ${service.name}" else "+ ${service.name}", modifier = Modifier.fillMaxWidth(), fontSize = 11.sp)
                }
            }
        }
        if (offers.isEmpty()) Text(stringResource(R.string.public_provider_editor_no_services), color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
        offers.forEachIndexed { index, offer ->
            val service = ServiceTaxonomyCatalog.services.firstOrNull { it.id == offer.serviceId }
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                Column(Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(service?.name ?: offer.serviceId, Modifier.weight(1f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        IconButton(onClick = { offers.removeAt(index) }, enabled = !isSaving) {
                            Icon(Icons.Default.Delete, contentDescription = stringResource(R.string.public_provider_editor_remove_service))
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = offer.priceText,
                            onValueChange = { text ->
                                if (text.isEmpty() || text.all(Char::isDigit)) {
                                    offers[index] = offer.copy(priceText = text.take(12))
                                    validationMessage = null
                                }
                            },
                            label = { Text(stringResource(R.string.public_provider_editor_price_ugx)) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            enabled = !isSaving,
                            modifier = Modifier.weight(1f)
                        )
                        Column {
                            TextButton(onClick = { selectedOfferIdForUnit = offer.serviceId }, enabled = !isSaving) {
                                Text(offer.priceUnit ?: stringResource(R.string.public_provider_editor_choose_unit), fontSize = 10.sp)
                            }
                            DropdownMenu(
                                expanded = selectedOfferIdForUnit == offer.serviceId,
                                onDismissRequest = { selectedOfferIdForUnit = null }
                            ) {
                                listOf("HOUR", "JOB", "VISIT", "SESSION", "DAY", "ITEM").forEach { unit ->
                                    DropdownMenuItem(
                                        text = { Text(unit.lowercase().replaceFirstChar { it.uppercase() }) },
                                        onClick = {
                                            offers[index] = offer.copy(priceUnit = unit)
                                            selectedOfferIdForUnit = null
                                        }
                                    )
                                }
                            }
                        }
                    }
                    Text(stringResource(R.string.public_provider_editor_price_optional), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Switch(checked = showApproximateDistance, onCheckedChange = { showApproximateDistance = it }, enabled = !isSaving)
            Column {
                Text(stringResource(R.string.public_provider_editor_distance_title), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                Text(stringResource(R.string.public_provider_editor_distance_help), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Switch(checked = showApproximateMapLocation, onCheckedChange = { showApproximateMapLocation = it }, enabled = !isSaving)
            Column {
                Text(stringResource(R.string.public_provider_editor_map_location_title), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                Text(stringResource(R.string.public_provider_editor_map_location_help), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(stringResource(R.string.public_provider_editor_photo_title), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Text(stringResource(R.string.public_provider_editor_photo_help), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onPickPhoto, enabled = !isSaving) {
                    Text(stringResource(R.string.public_provider_editor_photo_upload))
                }
                if (photoUploadState.isUploading) {
                    CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.public_provider_editor_photo_uploading), fontSize = 10.sp)
                }
            }
            photoUploadState.errorMessage?.let {
                Text(stringResource(R.string.public_provider_editor_photo_upload_error), color = MaterialTheme.colorScheme.error, fontSize = 10.sp)
            }
            if (!photoStoragePath.isNullOrBlank()) {
                Text(stringResource(R.string.public_provider_editor_photo_selected), fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        checked = publishPhoto,
                        onCheckedChange = { publishPhoto = it },
                        enabled = !isSaving
                    )
                    Text(stringResource(R.string.public_provider_editor_photo_publish), fontSize = 11.sp)
                }
                TextButton(onClick = { photoStoragePath = null; publishPhoto = false }, enabled = !isSaving) {
                    Text(stringResource(R.string.public_provider_editor_photo_remove), fontSize = 10.sp)
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = publish, onCheckedChange = { publish = it; validationMessage = null }, enabled = !isSaving)
            Column {
                Text(stringResource(R.string.public_provider_editor_publish_title), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                Text(stringResource(R.string.public_provider_editor_publish_help), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        validationMessage?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 11.sp) }
        Button(
            onClick = {
                val areas = serviceAreaText.split(',').map(String::trim).filter(String::isNotBlank).distinctBy { it.lowercase() }
                val invalidAreas = areas.size !in 1..8 || areas.any { it.length > 80 }
                val mappedOffers = offers.map { offer ->
                    val wholeUgx = offer.priceText.toLongOrNull()?.takeIf { it > 0L }
                    val minor = wholeUgx?.let { runCatching { Math.multiplyExact(it, Money.MINOR_UNITS_PER_UNIT) }.getOrNull() }
                    PublicProviderServiceOfferDraft(
                        serviceId = offer.serviceId,
                        priceMinor = if (offer.priceText.isBlank()) null else minor,
                        priceUnit = if (offer.priceText.isBlank()) null else offer.priceUnit
                    )
                }
                val invalidPrice = offers.any { offer ->
                    if (offer.priceText.isBlank()) false
                    else offer.priceText.toLongOrNull()?.let { it > 0L && runCatching { Math.multiplyExact(it, Money.MINOR_UNITS_PER_UNIT) }.isSuccess } != true || offer.priceUnit == null
                }
                if (displayName.trim().isBlank() || areas.isEmpty() || invalidAreas || offers.isEmpty() || invalidPrice) {
                    validationMessage = when {
                        displayName.trim().isBlank() -> nameRequiredMessage
                        areas.isEmpty() -> areaRequiredMessage
                        invalidAreas -> areaInvalidMessage
                        offers.isEmpty() -> serviceRequiredMessage
                        else -> invalidPriceMessage
                    }
                } else {
                    validationMessage = null
                    onSave(
                        PublicProviderProfileDraft(
                            displayName = displayName.trim(),
                            category = category,
                            tagline = tagline.trim(),
                            bio = bio.trim(),
                            serviceArea = areas,
                            services = mappedOffers,
                            showApproximateDistance = showApproximateDistance,
                            showApproximateMapLocation = showApproximateMapLocation,
                            photoStoragePath = photoStoragePath,
                            publishPhoto = publishPhoto,
                            published = publish,
                            profileUpdatedAtMillis = savedDraft?.profileUpdatedAtMillis
                        )
                    )
                }
            },
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (isSaving) CircularProgressIndicator(Modifier.height(18.dp), strokeWidth = 2.dp)
            else Text(if (publish) stringResource(R.string.public_provider_editor_publish_button) else stringResource(R.string.public_provider_editor_save_draft))
        }
        if (savedDraft?.published == true) {
            OutlinedButton(onClick = { publish = false; if (!isSaving) {
                val areas = serviceAreaText.split(',').map(String::trim).filter(String::isNotBlank).distinctBy { it.lowercase() }
                val invalidAreas = areas.size !in 1..8 || areas.any { it.length > 80 }
                val invalidPrice = offers.any { offer ->
                    if (offer.priceText.isBlank()) false
                    else offer.priceText.toLongOrNull()?.let { it > 0L && runCatching { Math.multiplyExact(it, Money.MINOR_UNITS_PER_UNIT) }.isSuccess } != true || offer.priceUnit == null
                }
                if (displayName.trim().isBlank() || areas.isEmpty() || invalidAreas || offers.isEmpty() || invalidPrice) {
                    validationMessage = when {
                        displayName.trim().isBlank() -> nameRequiredMessage
                        areas.isEmpty() -> areaRequiredMessage
                        invalidAreas -> areaInvalidMessage
                        offers.isEmpty() -> serviceRequiredMessage
                        else -> invalidPriceMessage
                    }
                } else {
                    onSave(PublicProviderProfileDraft(
                        displayName = displayName.trim(),
                        category = category,
                        tagline = tagline.trim(),
                        bio = bio.trim(),
                        serviceArea = areas,
                        services = offers.map { offer ->
                            val major = offer.priceText.toLongOrNull()?.takeIf { it > 0L }
                            val minor = major?.let { runCatching { Math.multiplyExact(it, Money.MINOR_UNITS_PER_UNIT) }.getOrNull() }
                            PublicProviderServiceOfferDraft(offer.serviceId, if (offer.priceText.isBlank()) null else minor, if (offer.priceText.isBlank()) null else offer.priceUnit)
                        },
                        showApproximateDistance = showApproximateDistance,
                        showApproximateMapLocation = showApproximateMapLocation,
                        photoStoragePath = photoStoragePath,
                        publishPhoto = publishPhoto,
                        published = false,
                        profileUpdatedAtMillis = savedDraft.profileUpdatedAtMillis
                    ))
                }
            } }, enabled = !isSaving, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.public_provider_editor_unpublish))
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}
