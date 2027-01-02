package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.UserProfileEntity
import com.example.ui.theme.*
import androidx.compose.material3.MaterialTheme

/**
 * ROLE-003, KYC-006 & TRAIN-003: Worker Verification & Activation Gate Screen
 * Restricts access to bidding and the Freelancer Dashboard until National ID verification,
 * 2-guarantor checks, and 2-3 day training modules are verified by administrators.
 */
@Composable
fun WorkerVerificationStatusView(
    userProfile: UserProfileEntity?,
    onStartVerification: () -> Unit,
    onStartTraining: () -> Unit,
    onSwitchToClientMode: () -> Unit,
    modifier: Modifier = Modifier,
    kycStatusAvailable: Boolean,
    isStatusRefreshing: Boolean = false,
    activationStatusAvailable: Boolean,
    trainingStatusAvailable: Boolean,
    onRefreshStatus: () -> Unit
) {
    val kycStatus = when {
        !kycStatusAvailable && isStatusRefreshing -> "CHECKING"
        !kycStatusAvailable -> "UNAVAILABLE"
        else -> userProfile?.workerKycStatus ?: "UNVERIFIED"
    }
    val isTrainingDone = userProfile?.trainingCompleted ?: false
    val isActivated = userProfile?.isWorkerActivated ?: false

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .verticalScroll(rememberScrollState())
            // OBS-009: the `+` FAB floats over this content and sat on top of the CTA at the bottom --
            // "Begin Worker Verification" in the owner's screenshots, with the button's label area
            // covered. The FAB is drawn by the Scaffold ABOVE the screen, so no padding on the button
            // itself can help; the scrollable content has to end above it. 88dp is the 48dp FAB plus
            // its 8dp elevation margin and this view's own 20dp gutter, rounded up -- the provider feed
            // beside this screen reserves 90dp for the same reason, and the two should not disagree.
            .padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 88.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Status Header Badge
        Box(
            modifier = Modifier
                .size(72.dp)
                .clip(CircleShape)
                .background(
                    when (kycStatus) {
                        "APPROVED" -> Emerald100
                        "PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUIRED",
                        "CHECKING", "UNAVAILABLE" -> Amber100
                        "REJECTED", "SUSPENDED" -> RedDangerLight
                        else -> Slate200
                    }
                ),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = when (kycStatus) {
                    "APPROVED" -> Icons.Default.CheckCircle
                    "PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW" -> Icons.Default.HourglassTop
                    "CHANGES_REQUIRED" -> Icons.Default.EditNote
                    "REJECTED", "SUSPENDED" -> Icons.Default.Block
                    "CHECKING", "UNAVAILABLE" -> Icons.Default.Refresh
                    else -> Icons.Default.Lock
                },
                contentDescription = null,
                tint = when (kycStatus) {
                    "APPROVED" -> Emerald600
                    "PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUIRED",
                    "CHECKING", "UNAVAILABLE" -> Amber700
                    "REJECTED", "SUSPENDED" -> RedDanger
                    else -> Slate700
                },
                modifier = Modifier.size(36.dp)
            )
        }

        Text(
            text = when (kycStatus) {
                "APPROVED" -> "Worker Profile Verified"
                "PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW" -> "Verification In Progress"
                "CHANGES_REQUIRED" -> "Changes Required on Documents"
                "REJECTED" -> "Verification Not Approved"
                "SUSPENDED" -> "Worker Account Suspended"
                "CHECKING" -> "Checking Verification Status"
                "UNAVAILABLE" -> "Verification Status Unavailable"
                "UNKNOWN" -> "Verification Status Needs Review"
                else -> "Worker Verification Required"
            },
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = Slate900,
            textAlign = TextAlign.Center
        )

        Text(
            text = when (kycStatus) {
                "APPROVED" -> when {
                    !trainingStatusAvailable -> "Your identity is approved, but we could not confirm your training status. Refresh before continuing; worker access remains locked."
                    !activationStatusAvailable -> "Your identity is approved, but we could not confirm your activation status. Refresh before accepting work."
                    !isTrainingDone -> "Your identity is approved. Complete worker rule training to continue toward activation."
                    !isActivated -> "Your identity and training are confirmed. Worker activation is still awaiting an administrator's decision."
                    else -> "Your account is activated and eligible for nearby jobs and direct quotes."
                }
                "PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW" -> "Your application is awaiting review. Check back for the server's current decision."
                "CHANGES_REQUIRED" -> "Please update the documents or details requested by the reviewer before resubmitting."
                "REJECTED" -> "Your worker application was not approved. Contact support for assistance."
                "SUSPENDED" -> "Worker access is suspended. Contact support if you need help understanding this decision."
                "CHECKING" -> "Checking the server for your current review decision. Worker access stays locked until it is confirmed."
                "UNAVAILABLE" -> "We couldn't reach the server to confirm your current review decision. Worker access stays locked; check your connection and retry. This does not mean your application was rejected."
                "UNKNOWN" -> "The server returned a status this app cannot interpret. Worker access stays locked. Refresh or contact support; don't submit another application."
                else -> "To offer services, receive quote requests, and get hired by neighbors, please complete verification."
            },
            fontSize = 14.sp,
            color = Slate600,
            textAlign = TextAlign.Center,
            lineHeight = 20.sp
        )

        Spacer(modifier = Modifier.height(8.dp))

        // Do not turn an unavailable server read into a false "not submitted" checklist.
        if (kycStatusAvailable && kycStatus != "UNKNOWN") {
        // Verification Steps Checklist Card
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Text(
                    text = stringResource(R.string.workerverifi_activation_checklist),
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )

                // Step 1: National ID & Identity
                VerificationStepRow(
                    stepNumber = "1",
                    title = "National ID & Selfie Liveness",
                    subtitle = when (kycStatus) {
                        "APPROVED" -> "Verified (Uganda National ID)"
                        "SUBMITTED", "UNDER_REVIEW", "PENDING_REVIEW" -> "Application under review"
                        "CHANGES_REQUIRED" -> "Reviewer requested an update"
                        "REJECTED" -> "Not approved; contact support"
                        "SUSPENDED" -> "Worker access suspended"
                        else -> "Submit valid government ID card"
                    },
                    isComplete = kycStatus == "APPROVED",
                    isInProgress = kycStatus in setOf("PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW")
                )

                // Step 2: 2 Distinct Guarantors
                VerificationStepRow(
                    stepNumber = "2",
                    title = "Two Verified Local Guarantors",
                    subtitle = when (kycStatus) {
                        "APPROVED" -> "Guarantors validated"
                        "SUBMITTED", "UNDER_REVIEW", "PENDING_REVIEW" -> "Application under review"
                        "CHANGES_REQUIRED" -> "Reviewer requested an update"
                        "REJECTED" -> "Not approved; contact support"
                        "SUSPENDED" -> "Worker access suspended"
                        else -> "Provide 2 neighborhood references with phone & ID"
                    },
                    isComplete = kycStatus == "APPROVED",
                    isInProgress = kycStatus in setOf("PENDING_REVIEW", "SUBMITTED", "UNDER_REVIEW")
                )

                // Step 3: Skill Evidence & 2-3 Day Training
                VerificationStepRow(
                    stepNumber = "3",
                    title = "Trade Safety & Rule Training",
                    subtitle = when {
                        !trainingStatusAvailable -> "Could not confirm current training status"
                        isTrainingDone -> "Training Completed (100%)"
                        else -> "Complete mandatory worker rules training"
                    },
                    isComplete = trainingStatusAvailable && isTrainingDone,
                    isInProgress = trainingStatusAvailable && kycStatus == "APPROVED" && !isTrainingDone
                )
            }
        }
        }

        // Action Buttons
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (!kycStatusAvailable || kycStatus == "UNKNOWN" ||
                kycStatus in setOf("SUBMITTED", "UNDER_REVIEW", "PENDING_REVIEW") ||
                (kycStatus == "APPROVED" &&
                    (!trainingStatusAvailable || !activationStatusAvailable))) {
                OutlinedButton(
                    onClick = onRefreshStatus,
                    enabled = !isStatusRefreshing,
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(imageVector = Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(if (isStatusRefreshing) "Checking status…" else "Refresh worker status")
                }
            }
            if (kycStatusAvailable && (kycStatus == "UNVERIFIED" || kycStatus == "CHANGES_REQUIRED")) {
                Button(
                    onClick = onStartVerification,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = ForestGreen)
                ) {
                    Icon(
                        imageVector = if (kycStatus == "CHANGES_REQUIRED") Icons.Default.EditNote else Icons.Default.Badge,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (kycStatus == "CHANGES_REQUIRED") "Resubmit KYC Documents" else "Begin Worker Verification",
                        fontWeight = FontWeight.SemiBold
                    )
                }
            } else if (kycStatusAvailable && kycStatus == "APPROVED" &&
                trainingStatusAvailable && !isTrainingDone) {
                Button(
                    onClick = onStartTraining,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryIndigo)
                ) {
                    Icon(imageVector = Icons.Default.School, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(stringResource(R.string.workerverifi_complete_safety_training), fontWeight = FontWeight.SemiBold)
                }
            }

            OutlinedButton(
                onClick = onSwitchToClientMode,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Slate700)
            ) {
                Icon(imageVector = Icons.Default.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text(stringResource(R.string.workerverifi_switch_back_to_hire_a_neighbor))
            }
        }
    }
}

@Composable
private fun VerificationStepRow(
    stepNumber: String,
    title: String,
    subtitle: String,
    isComplete: Boolean,
    isInProgress: Boolean
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(
                    when {
                        isComplete -> Emerald100
                        isInProgress -> Amber100
                        else -> Slate100
                    }
                )
                .border(
                    width = 1.dp,
                    color = when {
                        isComplete -> Emerald500
                        isInProgress -> Amber500
                        else -> Slate300
                    },
                    shape = CircleShape
                ),
            contentAlignment = Alignment.Center
        ) {
            if (isComplete) {
                Icon(
                    imageVector = Icons.Default.Check,
                    contentDescription = null,
                    tint = Emerald600,
                    modifier = Modifier.size(18.dp)
                )
            } else {
                Text(
                    text = stepNumber,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isInProgress) Amber800 else Slate600
                )
            }
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = Slate900
            )
            Text(
                text = subtitle,
                fontSize = 12.sp,
                color = if (isInProgress) Amber800 else Slate500
            )
        }
    }
}
