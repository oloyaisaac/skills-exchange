package com.example.ui.components

import android.net.Uri
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.RemoveCircle
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import coil.compose.AsyncImage
import com.example.R
import com.example.data.remote.TranscribedVoiceJob
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.util.JobMoney
import com.example.util.Money
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import androidx.compose.material3.MaterialTheme

/**
 * Three-step quick-request sheet.
 *
 * R01-P2-01: this file was previously spliced together — helper composables were inserted into the
 * middle of [QuickRequestDrawer]'s body, the `package`/import header appeared twice, and the
 * `onPostJob` lambda contained `materialsP rovidedBy`. It now holds one coherent declaration per
 * composable, and every value it submits is one the caller actually accepts.
 *
 * Photos are selectable and previewed locally and handed to the caller as URIs; the caller uploads
 * them after the job id exists, because `storage.rules` authorizes the job's folder against the
 * stored job document. The drawer therefore never invents a URL.
 */
@Composable
fun JobTypeSelector(
    jobType: String,
    recurringSchedule: String,
    onJobTypeChange: (String) -> Unit,
    onScheduleChange: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            JobTypeChip(
                label = "One-Time",
                selected = jobType == "ONE_TIME",
                onClick = { onJobTypeChange("ONE_TIME") },
                modifier = Modifier.weight(1f)
            )
            JobTypeChip(
                label = "Recurring",
                selected = jobType == "RECURRING",
                onClick = { onJobTypeChange("RECURRING") },
                modifier = Modifier.weight(1f)
            )
        }
        if (jobType == "RECURRING") {
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("DAILY", "WEEKLY", "MONTHLY").forEach { schedule ->
                    JobTypeChip(
                        label = schedule.lowercase().replaceFirstChar { it.uppercase() },
                        selected = recurringSchedule == schedule,
                        onClick = { onScheduleChange(schedule) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@Composable
private fun JobTypeChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = if (selected) Emerald100 else Slate100,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) Emerald500 else Slate300),
        modifier = modifier.clickable(onClick = onClick)
    ) {
        Text(
            text = label,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            color = if (selected) Emerald700 else Slate600,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(vertical = 6.dp)
        )
    }
}

@Composable
fun PhotoPreviewCard(
    uri: String,
    onRemove: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.fillMaxWidth().padding(vertical = 4.dp),
        shape = RoundedCornerShape(8.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AsyncImage(
                model = uri,
                contentDescription = "Photo preview",
                modifier = Modifier.size(60.dp).clip(RoundedCornerShape(6.dp))
            )
            IconButton(onClick = onRemove, modifier = Modifier.height(24.dp)) {
                Icon(Icons.Default.RemoveCircle, contentDescription = "Remove photo", tint = RedDanger)
            }
        }
    }
}

@Composable
fun JobPhotoPicker(
    selectedUris: List<Uri>,
    onUrisChange: (List<Uri>) -> Unit,
    maxPhotos: Int,
    modifier: Modifier = Modifier,
    onUriRemoved: (Uri) -> Unit = {}
) {
    var showPicker by remember { mutableStateOf(false) }

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            selectedUris.take(maxPhotos).forEachIndexed { index, uri ->
                Box {
                    AsyncImage(
                        model = uri,
                        contentDescription = "Photo $index",
                        modifier = Modifier.size(72.dp).clip(RoundedCornerShape(6.dp))
                    )
                    IconButton(
                        onClick = {
                            val remaining = selectedUris.filterNot { it == uri }
                            onUrisChange(remaining)
                            if (uri !in remaining) onUriRemoved(uri)
                        },
                        // R12-P2-04: 48dp touch target for removing a photo.
                        modifier = Modifier.size(48.dp).align(Alignment.TopEnd)
                    ) {
                        Icon(Icons.Default.Close, contentDescription = "Remove photo", tint = RedDanger)
                    }
                }
            }
            if (selectedUris.size < maxPhotos) {
                OutlinedButton(
                    onClick = { showPicker = true },
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(stringResource(R.string.quickreq_add_photo), fontSize = 11.sp)
                }
            }
        }

        if (showPicker) {
            PhotoPickerDialog(
                onDismissRequest = { showPicker = false },
                initialUriList = selectedUris,
                onUrisSelected = onUrisChange,
                maxPhotos = maxPhotos
            )
        }
    }
}

@Composable
fun PhotoPickerDialog(
    onDismissRequest: () -> Unit,
    initialUriList: List<Uri>,
    onUrisSelected: (List<Uri>) -> Unit,
    maxPhotos: Int
) {
    val context = LocalContext.current
    var selectedList by remember { mutableStateOf(initialUriList) }
    var photoAccessError by remember { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(maxOf(2, maxPhotos))
    ) { uris ->
        if (uris.isNotEmpty()) {
            selectedList = (selectedList + uris).distinct().take(maxPhotos)
            photoAccessError = false
        }
    }

    AlertDialog(
        onDismissRequest = onDismissRequest,
        title = { Text(stringResource(R.string.quickreq_select_photos)) },
        text = {
            Column {
                if (selectedList.isEmpty()) {
                    Text(stringResource(R.string.quickreq_no_photos_selected_yet), fontSize = 12.sp, color = Slate500)
                } else {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(selectedList) { uri ->
                            AsyncImage(
                                model = uri,
                                contentDescription = "Selected photo",
                                modifier = Modifier.size(80.dp).clip(RoundedCornerShape(8.dp))
                            )
                        }
                    }
                }
                if (photoAccessError) {
                    Text(
                        text = stringResource(R.string.quickreq_photo_access_not_retained),
                        color = MaterialTheme.colorScheme.error,
                        fontSize = 12.sp
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = selectedList.isNotEmpty(),
                onClick = {
                    val resolver = context.contentResolver
                    val unretained = selectedList.filterNot { uri ->
                        try {
                            fun hasPersistedReadGrant() = resolver.persistedUriPermissions.any {
                                it.uri == uri && it.isReadPermission
                            }
                            if (!hasPersistedReadGrant()) {
                                resolver.takePersistableUriPermission(
                                    uri,
                                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                                )
                            }
                            hasPersistedReadGrant()
                        } catch (_: Exception) {
                            false
                        }
                    }
                    if (unretained.isNotEmpty()) {
                        // Do not hand a temporary-only URI to the durable upload queue. Keep only
                        // references whose read access will survive process death and let the user
                        // reselect any rejected photo.
                        val rejected = unretained.toSet()
                        selectedList = selectedList.filterNot { it in rejected }
                        onUrisSelected(selectedList)
                        photoAccessError = true
                    } else {
                        photoAccessError = false
                        onUrisSelected(selectedList)
                        onDismissRequest()
                    }
                }
            ) { Text(stringResource(R.string.quickreq_done)) }
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                if (selectedList.size < maxPhotos) {
                    TextButton(
                        onClick = {
                            picker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        }
                    ) { Text(stringResource(R.string.quickreq_add)) }
                }
                TextButton(onClick = onDismissRequest) { Text(stringResource(R.string.quickreq_cancel)) }
            }
        }
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppointmentsDatePicker(
    selectedDate: Long,
    onDateChange: (Long) -> Unit,
    modifier: Modifier = Modifier
) {
    var showPicker by remember { mutableStateOf(false) }
    val formatter = DateTimeFormatter.ofPattern("MMM dd, yyyy")
    val displayDate = if (selectedDate > 0) {
        Instant.ofEpochMilli(selectedDate).atZone(ZoneId.systemDefault()).format(formatter)
    } else {
        "No date set"
    }

    Column(modifier = modifier.fillMaxWidth()) {
        OutlinedButton(
            onClick = { showPicker = true },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(6.dp)
        ) {
            Text(displayDate, fontSize = 12.sp)
            if (selectedDate <= 0) {
                Text(stringResource(R.string.quickreq_pick_date), color = Slate500, fontSize = 12.sp)
            }
        }

        if (showPicker) {
            val datePickerState = rememberDatePickerState(
                initialSelectedDateMillis = selectedDate.takeIf { it > 0 }
            )
            DatePickerDialog(
                onDismissRequest = { showPicker = false },
                confirmButton = {
                    TextButton(
                        onClick = {
                            val base = datePickerState.selectedDateMillis
                            if (base != null) {
                                // Keep any time that was already chosen; default to 09:00 UTC.
                                val zone = ZoneOffset.UTC
                                val previous = if (selectedDate > 0) {
                                    Instant.ofEpochMilli(selectedDate).atZone(zone).toLocalTime()
                                } else {
                                    LocalTime.of(9, 0)
                                }
                                val date = Instant.ofEpochMilli(base).atZone(zone).toLocalDate()
                                onDateChange(
                                    LocalDateTime.of(date, previous).toInstant(zone).toEpochMilli()
                                )
                            }
                            showPicker = false
                        }
                    ) { Text("OK") }
                },
                dismissButton = {
                    TextButton(onClick = { showPicker = false }) { Text(stringResource(R.string.quickreq_cancel)) }
                }
            ) {
                DatePicker(state = datePickerState)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppointmentsTimePicker(
    selectedTime: Long,
    onTimeChange: (Long) -> Unit,
    modifier: Modifier = Modifier
) {
    var showPicker by remember { mutableStateOf(false) }
    val formatter = DateTimeFormatter.ofPattern("HH:mm")
    val displayTime = if (selectedTime > 0) {
        Instant.ofEpochMilli(selectedTime).atZone(ZoneOffset.UTC).format(formatter)
    } else {
        "No time set"
    }

    Column(modifier = modifier.fillMaxWidth()) {
        OutlinedButton(
            onClick = { showPicker = true },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(6.dp)
        ) {
            Text(displayTime, fontSize = 12.sp)
            if (selectedTime <= 0) {
                Text(stringResource(R.string.quickreq_pick_time), color = Slate500, fontSize = 12.sp)
            }
        }

        if (showPicker) {
            val timeState = rememberTimePickerState(
                initialHour = if (selectedTime > 0) {
                    Instant.ofEpochMilli(selectedTime).atZone(ZoneOffset.UTC).hour
                } else 9,
                initialMinute = if (selectedTime > 0) {
                    Instant.ofEpochMilli(selectedTime).atZone(ZoneOffset.UTC).minute
                } else 0,
                is24Hour = true
            )
            AlertDialog(
                onDismissRequest = { showPicker = false },
                title = { Text(stringResource(R.string.quickreq_pick_time_2)) },
                text = { TimePicker(state = timeState) },
                confirmButton = {
                    TextButton(
                        onClick = {
                            val date = if (selectedTime > 0) {
                                Instant.ofEpochMilli(selectedTime).atZone(ZoneOffset.UTC).toLocalDate()
                            } else {
                                LocalDate.now(ZoneOffset.UTC)
                            }
                            onTimeChange(
                                LocalDateTime.of(date, LocalTime.of(timeState.hour, timeState.minute))
                                    .toInstant(ZoneOffset.UTC)
                                    .toEpochMilli()
                            )
                            showPicker = false
                        }
                    ) { Text("OK") }
                },
                dismissButton = {
                    TextButton(onClick = { showPicker = false }) { Text(stringResource(R.string.quickreq_cancel)) }
                }
            )
        }
    }
}

@Composable
fun AddressDetailsRow(
    streetAddress: String,
    apartmentSuite: String,
    landmarkDirections: String,
    onStreetAddressChange: (String) -> Unit,
    onApartmentSuiteChange: (String) -> Unit,
    onLandmarkDirectionsChange: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = streetAddress,
            onValueChange = onStreetAddressChange,
            label = { Text(stringResource(R.string.quickreq_street_address_road)) },
            placeholder = { Text(stringResource(R.string.quickreq_e_g_main_street_near_city)) },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(6.dp),
            singleLine = true
        )
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(
            value = apartmentSuite,
            onValueChange = onApartmentSuiteChange,
            label = { Text(stringResource(R.string.quickreq_apartment_suite_building)) },
            placeholder = { Text(stringResource(R.string.quickreq_e_g_2b_green_apartments)) },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(6.dp),
            singleLine = true
        )
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(
            value = landmarkDirections,
            onValueChange = onLandmarkDirectionsChange,
            label = { Text(stringResource(R.string.quickreq_landmark_directions)) },
            placeholder = { Text(stringResource(R.string.quickreq_e_g_blue_gate_near_the)) },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(6.dp),
            singleLine = false
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickRequestDrawer(
    initialTitle: String? = null,
    initialCategory: String? = null,
    requestContextName: String? = null,
    onPostJob: (
        title: String,
        category: String,
        description: String,
        budget: Double,
        urgency: String,
        materialsProvidedBy: String,
        laborHours: Double,
        laborRate: Double,
        jobType: String,
        recurringSchedule: String,
        streetAddress: String,
        apartmentSuite: String,
        landmarkDirections: String,
        scheduledAt: Long,
        photoUris: List<Uri> // SEC-008: was List<String>; the drawer always passed emptyList()
    ) -> Unit,
    onStartVoiceRecord: () -> Unit = {},
    onStopVoiceRecordAndTranscribe: () -> Unit = {},
    transcribedVoiceJob: TranscribedVoiceJob? = null,
    /// Set when the last recording could not be used. The drawer then clears the form rather than
    /// leaving values that appear to belong to the audio the user just spoke.
    audioTranscriptionError: String? = null,
    /// Set when the last post was rejected before anything was saved.
    postError: String? = null,
    isAudioRecording: Boolean = false,
    isAudioTranscribing: Boolean = false,
    onPhotoUriRemoved: (Uri) -> Unit = {},
    onDismiss: () -> Unit
) {
    var step by remember { mutableIntStateOf(1) }
    var category by remember(initialCategory) { mutableStateOf(initialCategory ?: "Plumbing") }
    var title by remember(initialTitle) { mutableStateOf(initialTitle.orEmpty()) }
    var description by remember { mutableStateOf("") }
    var urgency by remember { mutableStateOf("Today") }
    // ACCURACY: this used to default to "120", i.e. 120 UGX, for every request. A user who never
    // touched the field posted a real job at a price they never chose. It starts empty; the submit
    // guard already requires a positive amount.
    var budgetText by remember { mutableStateOf("") }
    var materialsProvidedBy by remember { mutableStateOf("RESIDENT") }
    var laborHoursText by remember { mutableStateOf("2.0") }
    var laborRateText by remember { mutableStateOf("") }
    var jobType by remember { mutableStateOf("ONE_TIME") }
    var recurringSchedule by remember { mutableStateOf("WEEKLY") }
    var streetAddress by remember { mutableStateOf("") }
    var apartmentSuite by remember { mutableStateOf("") }
    var landmarkDirections by remember { mutableStateOf("") }
    var scheduledDate by remember { mutableLongStateOf(0L) }
    var scheduledTime by remember { mutableLongStateOf(0L) }
    var photoUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var pricingError by remember { mutableStateOf(false) }
    // True when the speaker was heard clearly enough to fill the form from the recording.
    var voiceFilledForm by remember { mutableStateOf(false) }
    // Shown when the recording was unusable: it may describe a DIFFERENT request than the one
    // currently in the form, so every field is cleared rather than left looking user-confirmed.
    var unusableRecordingNote by remember { mutableStateOf(false) }

    // System Back must follow the same path as the visible arrow. Closing through the Activity
    // otherwise bypasses selection-grant cleanup and leaves unsubmitted picker access retained.
    val handleDrawerBack = {
        if (step > 1) {
            step -= 1
        } else {
            photoUris.forEach(onPhotoUriRemoved)
            onDismiss()
        }
    }
    BackHandler(onBack = handleDrawerBack)

    LaunchedEffect(transcribedVoiceJob, audioTranscriptionError) {
        // Recompute both flags from scratch on every change. Deriving them from the previous state
        // let a dismissed error keep the "unusable recording" note on screen after the sheet was
        // reopened.
        unusableRecordingNote = false
        if (transcribedVoiceJob == null) voiceFilledForm = false
        // A failed recording arrives as an error with no suggestion. Clear the previous take so the
        // user cannot submit the old one believing it matches the audio they just spoke.
        if (audioTranscriptionError != null) {
            title = ""
            description = ""
            budgetText = ""
            voiceFilledForm = false
            unusableRecordingNote = true
            return@LaunchedEffect
        }
        val transcribed = transcribedVoiceJob ?: return@LaunchedEffect
        title = transcribed.suggestedTitle
        category = transcribed.suggestedCategory
        description = transcribed.suggestedDescription
        voiceFilledForm = true
        unusableRecordingNote = false
        // ACCURACY: a budget of 0 means the speaker never stated an amount. Leave the field empty
        // and let the user enter it, instead of showing "0" (or an invented figure) as if it were
        // what they said. R04: `toInt()` truncated (12,345.9 -> "12345"); the helper keeps the
        // amount readable back.
        budgetText = if (transcribed.suggestedBudget > 0) {
            Money.legacyMajorUnitsText(transcribed.suggestedBudget) ?: ""
        } else {
            ""
        }
    }

    val categories = listOf("Plumbing", "Electrical", "Mechanic", "Tutoring", "Cleaning", "Carpentry", "Gardening")
    val urgencies = listOf("Today", "This Week", "Scheduled")

    val scheduledAt = when {
        scheduledDate > 0 && scheduledTime > 0 -> {
            val date = Instant.ofEpochMilli(scheduledDate).atZone(ZoneOffset.UTC).toLocalDate()
            val time = Instant.ofEpochMilli(scheduledTime).atZone(ZoneOffset.UTC).toLocalTime()
            LocalDateTime.of(date, time).toInstant(ZoneOffset.UTC).toEpochMilli()
        }
        scheduledDate > 0 -> scheduledDate
        else -> 0L
    }

    // F-12.1: the review step said only "Scheduled: yes". The user had picked a date and a time from
    // two pickers; the confirmation showed neither, so there was no way to notice a wrong day before
    // posting. It now shows the moment that will be stored, in the device's own zone.
    val scheduledDisplay: String = when {
        scheduledAt <= 0 -> "as soon as possible"
        else -> {
            val moment = Instant.ofEpochMilli(scheduledAt).atZone(ZoneId.systemDefault())
            moment.format(DateTimeFormatter.ofPattern("EEE d MMM, HH:mm"))
        }
    }
    // A date already in the past is accepted by the picker, stored, and sent to Firestore -- where
    // nothing reads it -- so the app must not present it as a real appointment. Warn at the point of
    // confirmation instead of silently posting a job for a moment that has already happened.
    val scheduledInPast = scheduledAt in 1..(System.currentTimeMillis() - 60_000L)

    val budgetValue = budgetText.toDoubleOrNull()
    val laborHours = laborHoursText.toDoubleOrNull() ?: 0.0
    val laborRate = laborRateText.toDoubleOrNull() ?: 0.0
    // R04: the review step showed the raw typed string ("UGX 12." / "UGX 007"), which is not the
    // price the request will carry. Show the amount [JobMoney.split] will actually store, or say it
    // cannot be priced. Display only: JobMoney.split stays the authority.
    val budgetDisplay: String = when {
        budgetValue == null -> "not set"
        // Deciding priceability here keeps the review honest without pre-empting the submit guard.
        JobMoney.splitProbe(budgetValue) == null -> "cannot be priced"
        else -> CurrencyRegion.format(budgetValue)
    }
    // ACCURACY: the budget field is the user's ceiling, but the price that gets stored is NOT that
    // number. JobMoney.split() treats `budget` as the spend ceiling and derives
    // materials = max(budget - labour, 0) and the customer total is labour + materials; the worker
    // deduction is not added to the customer's price. When labour exceeds the budget, materials
    // clamp to 0 and the total still exceeds what was typed (50,000 typed, 2h x 60,000 labour ->
    // 120,000 customer total). The old review step echoed the raw typed number, so the user confirmed
    // a price the job did not carry. Show the real total.
    val priceSplit = if (budgetValue != null && budgetValue > 0) {
        JobMoney.split(laborHours, laborRate, budgetValue, materialsProvidedBy)
    } else {
        null
    }
    val enteredBudgetMinor = budgetValue?.let(JobMoney::splitProbe)
    val overBudget = priceSplit != null && enteredBudgetMinor != null && priceSplit.grandTotalMinor > enteredBudgetMinor

    val canContinue = when (step) {
        1 -> title.isNotBlank() && description.isNotBlank() && budgetValue != null && budgetValue > 0
        // F-12.2: "Scheduled" was one of the three urgency choices and step 2 -- the step that owns
        // the date and time pickers -- accepted anything. A user could therefore post a request that
        // announces itself as scheduled while carrying no moment at all, and the review step's only
        // hint was the word "Scheduled" next to urgency. Require the thing the word promises.
        2 -> urgency != "Scheduled" || scheduledAt > 0
        else -> true
    }

    // T31 / OBS-013: this was a `ModalBottomSheet` -- drag handle at the top, rounded corners, a
    // dimmed dashboard behind it -- for a three-step form that decides what job gets posted and what
    // it costs. Owner screenshot `05-job-creation-sheet.jpg` shows the result: the form is squeezed
    // into the lower two-thirds of the screen with the scrim visible above it, and the on-screen
    // keyboard in step 1 fights the sheet. Job creation is a destination, not a peek.
    //
    // It is now a full-screen surface with an explicit close affordance and status-bar insets, so it
    // owns the whole viewport and survives a keyboard without re-laying out around a handle.
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = handleDrawerBack) {
                    Icon(
                        imageVector = Icons.Default.ArrowBack,
                        contentDescription = if (step > 1) "Back to step ${step - 1}" else "Close",
                        tint = MaterialTheme.colorScheme.onSurface
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.quickreq_post_micro_job_request),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = SignalBlue
                    )
                    Text(
                        // T48: was `Slate900`, a hardcoded near-black, so this heading vanished
                        // against the dark surface.
                        text = stringResource(R.string.quickreq_step_step_of_3),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    listOf(1, 2, 3).forEach { index ->
                        Box(
                            modifier = Modifier
                                .size(width = 24.dp, height = 6.dp)
                                .background(
                                    if (index <= step) SignalBlue else Slate200,
                                    RoundedCornerShape(3.dp)
                                )
                        )
                    }
                }
            }

            Spacer(Modifier.height(12.dp))
            if (!requestContextName.isNullOrBlank()) {
                Text(
                    text = stringResource(R.string.public_provider_request_context_disclosure, requestContextName),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontSize = 11.sp,
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                )
            }

            if (step == 1) {
                VoiceCaptureBanner(
                    isAudioRecording = isAudioRecording,
                    isAudioTranscribing = isAudioTranscribing,
                    onStart = onStartVoiceRecord,
                    onStop = onStopVoiceRecordAndTranscribe
                )
                if (unusableRecordingNote) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = audioTranscriptionError
                            ?: "We could not use that recording. Please type the request.",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.error
                    )
                }
                if (voiceFilledForm) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = stringResource(R.string.quickreq_voice_review),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                }
                Spacer(Modifier.height(12.dp))

                Text(stringResource(R.string.quickreq_category), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Spacer(Modifier.height(4.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(categories) { item ->
                        FilterChip(
                            selected = category == item,
                            onClick = { category = item },
                            label = { Text(item, fontSize = 11.sp) }
                        )
                    }
                }

                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text(stringResource(R.string.quickreq_title)) },
                    placeholder = { Text(stringResource(R.string.quickreq_e_g_fix_leaking_kitchen_tap)) },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text(stringResource(R.string.quickreq_description)) },
                    placeholder = { Text(stringResource(R.string.quickreq_what_needs_to_be_done)) },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = budgetText,
                        onValueChange = { budgetText = it.filter { ch -> ch.isDigit() || ch == '.' } },
                        label = { Text(stringResource(R.string.quickreq_budget_ugx)) },
                        // ACCURACY: never pre-fill an amount the user did not state. An empty field
                        // here is deliberate, and the supporting text explains why.
                        placeholder = { Text(stringResource(R.string.quickreq_enter_what_you_will_pay)) },
                        // Only explain an empty field when a recording actually filled the form;
                        // otherwise it is just a normal empty input.
                        supportingText = if (budgetText.isBlank() && voiceFilledForm) {
                            { Text(stringResource(R.string.quickreq_no_amount_was_heard_enter_it), fontSize = 10.sp) }
                        } else {
                            null
                        },
                        isError = budgetText.isNotBlank() && (budgetValue ?: 0.0) <= 0.0,
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = laborHoursText,
                        onValueChange = { laborHoursText = it.filter { ch -> ch.isDigit() || ch == '.' } },
                        label = { Text(stringResource(R.string.quickreq_hours)) },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = laborRateText,
                    onValueChange = { laborRateText = it.filter { ch -> ch.isDigit() || ch == '.' } },
                    label = { Text(stringResource(R.string.quickreq_rate_ugx_hour)) },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )

                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.quickreq_urgency), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    urgencies.forEach { option ->
                        FilterChip(
                            selected = urgency == option,
                            onClick = { urgency = option },
                            label = { Text(option, fontSize = 11.sp) }
                        )
                    }
                }

                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.quickreq_materials), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("RESIDENT", "PROVIDER", "NONE_NEEDED").forEach { option ->
                        FilterChip(
                            selected = materialsProvidedBy == option,
                            onClick = { materialsProvidedBy = option },
                            label = {
                                Text(
                                    option.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() },
                                    fontSize = 11.sp
                                )
                            }
                        )
                    }
                }
            }

            if (step == 2) {
                Text(stringResource(R.string.quickreq_job_site), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Spacer(Modifier.height(4.dp))
                AddressDetailsRow(
                    streetAddress = streetAddress,
                    apartmentSuite = apartmentSuite,
                    landmarkDirections = landmarkDirections,
                    onStreetAddressChange = { streetAddress = it },
                    onApartmentSuiteChange = { apartmentSuite = it },
                    onLandmarkDirectionsChange = { landmarkDirections = it }
                )

                Spacer(Modifier.height(10.dp))
                Text(stringResource(R.string.quickreq_when_optional), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Spacer(Modifier.height(4.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppointmentsDatePicker(
                        selectedDate = scheduledDate,
                        onDateChange = { scheduledDate = it },
                        modifier = Modifier.weight(1f)
                    )
                    AppointmentsTimePicker(
                        selectedTime = scheduledTime,
                        onTimeChange = { scheduledTime = it },
                        modifier = Modifier.weight(1f)
                    )
                }

                Spacer(Modifier.height(10.dp))
                Spacer(Modifier.height(4.dp))
                JobPhotoPicker(
                    selectedUris = photoUris,
                    onUrisChange = { photoUris = it },
                    maxPhotos = 3,
                    onUriRemoved = onPhotoUriRemoved
                )

                Spacer(Modifier.height(10.dp))
                Text(stringResource(R.string.quickreq_job_type), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Spacer(Modifier.height(4.dp))
                JobTypeSelector(
                    jobType = jobType,
                    recurringSchedule = recurringSchedule,
                    onJobTypeChange = { jobType = it },
                    onScheduleChange = { recurringSchedule = it }
                )
            }

            if (step == 3) {
                Text(stringResource(R.string.quickreq_review), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate600)
                Spacer(Modifier.height(6.dp))
                ReviewRow("Category", category)
                ReviewRow("Title", title)
                ReviewRow("Description", description)
                ReviewRow("Budget you entered", budgetDisplay)
                ReviewRow(
                    "Total you will be charged",
                    priceSplit?.let { CurrencyRegion.formatMinor(it.grandTotalMinor) } ?: "cannot be priced"
                )
                if (priceSplit != null) {
                    ReviewRow("of which labour", CurrencyRegion.formatMinor(priceSplit.laborTotalMinor))
                    // D-2026-11-24-48: the resident is charged NO platform fee, so there is deliberately
                    // no fee row here. This line used to read `ReviewRow("platform fee", ...)` and showed
                    // the resident a surcharge the approved policy does not charge -- a number that was
                    // on their screen, in their total, and (under the old model) in the MoMo request.
                    // The worker's 5% + 5% deduction is disclosed on the WORKER's screens instead.
                }
                if (overBudget) {
                    Text(
                        text = stringResource(R.string.quickreq_over_budget),
                        color = MaterialTheme.colorScheme.error,
                        fontSize = 11.sp
                    )
                }
                ReviewRow("Urgency", urgency)
                ReviewRow("Materials", materialsProvidedBy)
                ReviewRow("Job type", if (jobType == "RECURRING") "Recurring ($recurringSchedule)" else "One-time")
                ReviewRow("Address", listOf(streetAddress, apartmentSuite, landmarkDirections)
                    .filter { it.isNotBlank() }.joinToString(", ").ifBlank { "not set" })
                ReviewRow("Scheduled", scheduledDisplay)
                if (scheduledInPast) {
                    Text(
                        "That time has already passed. Pick a later one, or leave the date empty for " +
                            "\"as soon as possible\".",
                        color = MaterialTheme.colorScheme.error,
                        fontSize = 11.sp
                    )
                }
                ReviewRow("Photos", if (photoUris.isEmpty()) "none" else "${photoUris.size} selected (uploaded with the request)")
                if (pricingError) {
                    Text(stringResource(R.string.quickreq_check_the_budget_hours_and_rate), color = MaterialTheme.colorScheme.error)
                }
                if (postError != null) {
                    Spacer(Modifier.height(6.dp))
                    Text(postError, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
                }
            }

            Spacer(Modifier.height(16.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (step > 1) {
                    OutlinedButton(
                        onClick = { step -= 1 },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp)
                    ) { Text(stringResource(R.string.quickreq_back)) }
                }
                Button(
                    enabled = canContinue,
                    onClick = {
                        if (step < 3) {
                            step += 1
                        } else {
                            val budget = budgetValue ?: return@Button
                            if (JobMoney.split(laborHours, laborRate, budget, materialsProvidedBy) == null) {
                                pricingError = true
                                return@Button
                            }
                            pricingError = false
                            onPostJob(
                                title,
                                category,
                                description,
                                budget,
                                urgency,
                                materialsProvidedBy,
                                laborHours,
                                laborRate,
                                jobType,
                                recurringSchedule,
                                streetAddress,
                                apartmentSuite,
                                landmarkDirections,
                                scheduledAt,
                                photoUris
                            )
                        }
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(if (step < 3) "Continue" else "Post request")
                }
            }
        }
    }
    }

@Composable
private fun VoiceCaptureBanner(
    isAudioRecording: Boolean,
    isAudioTranscribing: Boolean,
    onStart: () -> Unit,
    onStop: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = if (isAudioRecording) RedDangerLight else Blue50,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (isAudioRecording) RedDanger else SignalBlue),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isAudioRecording) "Recording voice note..." else "Speak your request",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )
                Text(
                    text = if (isAudioTranscribing) {
                        "Transcribing..."
                    } else {
                        "Voice is transcribed into the form; review it before posting."
                    },
                    fontSize = 11.sp,
                    color = Slate500
                )
            }
            IconButton(
                onClick = { if (isAudioRecording) onStop() else onStart() },
                enabled = !isAudioTranscribing
            ) {
                Icon(
                    imageVector = if (isAudioRecording) Icons.Default.Stop else Icons.Default.Mic,
                    contentDescription = if (isAudioRecording) "Stop recording" else "Start recording",
                    tint = if (isAudioRecording) RedDanger else SignalBlue
                )
            }
        }
    }
}

@Composable
private fun ReviewRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, fontSize = 11.sp, color = Slate500)
        Text(value, fontSize = 11.sp, color = Slate900, fontWeight = FontWeight.Medium)
    }
}
