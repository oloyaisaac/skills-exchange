package com.example.data.remote

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import com.example.MainActivity
import com.example.R
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * NOTIF-002: Firebase Cloud Messaging Service
 * Handles push notifications for the Skills Exchange app.
 */
class SkillsExchangeMessagingService : FirebaseMessagingService() {

    /**
     * REM-052: this service's OWN scope, and the reason it is not the ad-hoc-scope defect.
     *
     * `onNewToken` is a callback with no caller to inherit a scope from, and the work it starts must
     * outlive the callback -- so some scope has to exist. The defect was never "a service has a
     * scope"; it was a scope declared in a singleton that nothing could ever cancel, so work
     * launched into it outlived the component that started it and survived sign-out mid-flight.
     *
     * This one is owned AND ended: `onDestroy` cancels it. That is the whole difference, and it is
     * what `cancellation propagates` means for a component with a lifecycle.
     */
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onDestroy() {
        // Nothing launched here should outlive the service.
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "FCMService"
        private const val CHANNEL_ID = "skills_exchange_notifications"
        private const val CHANNEL_NAME = "Skills Exchange"
        private const val CHANNEL_DESCRIPTION = "Notifications for jobs, payments, and updates"

        /**
         * Get the current FCM token
         */
        fun getToken(onResult: (String?) -> Unit) {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    onResult(task.result)
                } else {
                    Log.w(TAG, "Fetching FCM registration token failed", task.exception)
                    onResult(null)
                }
            }
        }

        /**
         * Delete the current FCM token (for logout)
         */
        fun deleteToken(onComplete: () -> Unit = {}) {
            FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener {
                onComplete()
            }
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        // R05-P2-02: the token is a device credential — never log it. It goes to the backend,
        // which stores it under the authenticated uid.
        Log.d(TAG, "FCM token refreshed; registering ${PushTokenRegistrar.redacted(token)}")
        PushTokenRegistrar.registerInBackground(token, serviceScope, com.example.util.SystemNotificationHelper.hasNotificationPermission(this))
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        Log.d(TAG, "FCM message received from: ${remoteMessage.from}")

        val notificationData = remoteMessage.data
        val currentUid = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid
        if (currentUid == null || notificationData["recipientUid"] != currentUid) return
        val expiresAt = notificationData["expiresAt"]?.toLongOrNull()
        if (expiresAt != null && expiresAt <= System.currentTimeMillis()) return
        // R05-P2-02: sender-controlled data is sanitised before it reaches an Intent or the shade.
        val type = PushPayloadSanitiser.sanitiseType(notificationData["type"])
        val title = PushPayloadSanitiser.clip(
            remoteMessage.notification?.title ?: notificationData["title"],
            PushPayloadSanitiser.MAX_TITLE_LENGTH,
            "Skills Exchange"
        )
        val body = PushPayloadSanitiser.clip(
            remoteMessage.notification?.body ?: notificationData["body"],
            PushPayloadSanitiser.MAX_BODY_LENGTH
        )
        val jobId = PushPayloadSanitiser.sanitiseJobId(notificationData["jobId"])
        // MATCH-011: an opportunity push names the attempt, and without it the notification can open
        // the job but not the offer -- the worker taps, lands on a job list, and the 25-second window
        // runs out while they look for the button.
        val attemptNumber = PushPayloadSanitiser.sanitiseAttemptNumber(notificationData["attemptNumber"])

        // REM-061: a settlement push ends the payment poll early. Recorded before the notification
        // is shown, because the notification is for a person and the state is for the app: a push
        // that only drew a banner would still leave the payment sheet asking the backend a question
        // whose answer just arrived.
        if (type == "MOMO_COLLECTION_SETTLED") {
            val accepted = CollectionSettlementBus.record(
                transactionRef = PushPayloadSanitiser.sanitiseTransactionRef(notificationData["transactionRef"]),
                jobId = jobId,
                status = PushPayloadSanitiser.sanitiseCollectionStatus(notificationData["status"]),
                escrowLocked = notificationData["escrowLocked"]
            )
            if (!accepted) {
                // A refused settlement payload is worth a log line, not a crash: the poll still
                // covers it. Logged without the raw value, which is sender-controlled.
                Log.w(TAG, "Ignored a malformed MOMO_COLLECTION_SETTLED payload")
            }
        }

        // Show notification
        showNotification(title, body, jobId, type, attemptNumber, currentUid)
    }

    private fun showNotification(
        title: String,
        body: String,
        jobId: String,
        type: String,
        attemptNumber: Int? = null,
        recipientUid: String
    ) {
        if (Build.VERSION.SDK_INT >= 33 && androidx.core.content.ContextCompat.checkSelfPermission(
                this, android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) return
        if (com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid != recipientUid) return
        createNotificationChannel()

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            // Extras do not distinguish PendingIntents. A unique URI preserves each tap's target.
            data = android.net.Uri.parse("skillsexchange://notification/${java.util.UUID.randomUUID()}")
            putExtra("recipientUid", recipientUid)
            putExtra("jobId", jobId)
            putExtra("notificationType", type)
            // Only set when the push actually named an attempt; an absent extra is how MainActivity
            // distinguishes "open this job" from "open the offer on this job".
            attemptNumber?.let { putExtra("attemptNumber", it) }
        }

        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notificationBuilder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pendingIntent)

        val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.notify(System.currentTimeMillis().toInt(), notificationBuilder.build())
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = CHANNEL_DESCRIPTION
            }
            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
        }
    }
}