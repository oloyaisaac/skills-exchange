package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Alignment
import com.example.data.remote.FirebaseService
import com.example.util.Breadcrumb
import com.example.util.CrashReporting
import com.example.ui.components.AppIntro
import com.example.ui.screens.MainScreen
import com.example.ui.screens.OnboardingScreen
import com.example.ui.theme.SignalBlue
import com.example.ui.theme.SkillsExchangeTheme
import com.example.ui.viewmodel.SkillsExchangeViewModel

class MainActivity : ComponentActivity() {
  private var notificationIntent by mutableStateOf<android.content.Intent?>(null)
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    notificationIntent = intent
    // REM-059: enable crash collection before anything else can fail.
    //
    // Crashlytics is off until this is called on a first run, so a build that never reaches here
    // ships no crash data -- which is the silent version of "we have crash reporting". Collection
    // is enabled for release only: a debug crash is the developer's own and carries their test data.
    //
    // `recordNonFatal` and `breadcrumb` are no-ops until Firebase is initialised, so this is safe
    // to call on a device with no `google-services.json`, and safe in unit tests.
    CrashReporting.setCollectionEnabled(!BuildConfig.DEBUG)
    CrashReporting.breadcrumb(Breadcrumb.APP_START)
    enableEdgeToEdge()
    setContent {
      var showIntro by rememberSaveable { mutableStateOf(true) }
      val viewModel: SkillsExchangeViewModel = viewModel()
      // Permission may change in Android Settings while the activity is paused. Refresh the
      // server evidence on resume, not only after our own permission dialog grants access.
      androidx.compose.runtime.DisposableEffect(viewModel) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
          if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) {
            viewModel.refreshPushRegistration()
          }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
      }

      // MATCH-011: act on the notification the user tapped.
      //
      // This Activity has never read its own Intent, so every notification tap opened the app at the
      // default screen. For an offer with a 25-second window that is the difference between accepting
      // a job and watching it expire while looking for it.
      //
      // Read once per Intent, keyed on the Intent itself: a reconfiguration must not re-trigger the
      // load, and a second notification while the app is open must.
      val launchIntent = notificationIntent
      androidx.compose.runtime.LaunchedEffect(launchIntent) {
        // An SMS link arrives as an ACTION_VIEW intent; a push arrives as extras. Both land here, and
        // they are handled in that order of specificity: a VIEW intent is the user having tapped a link
        // they were sent, which is a stronger signal of intent than a notification body.
        //
        // The reference is exchanged server-side rather than parsed into a job id here. The SMS
        // deliberately does not carry a job id, so there is nothing to parse -- and treating the
        // reference as if it were one would send a HMAC to a lookup that expects an id.
        val linkReference = if (launchIntent?.action == android.content.Intent.ACTION_VIEW) {
          com.example.util.OpportunityLink.referenceFrom(launchIntent.dataString)
        } else {
          null
        }
        if (linkReference != null) {
          viewModel.openOpportunityLink(linkReference)
        } else {
          val recipientUid = launchIntent?.getStringExtra("recipientUid")
          if (recipientUid != null && recipientUid != com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid) {
            return@LaunchedEffect
          }
          val attemptNumber = launchIntent?.getIntExtra("attemptNumber", 0)?.takeIf { it > 0 }
          val jobId = launchIntent?.getStringExtra("jobId").orEmpty()
          if (attemptNumber != null && jobId.isNotBlank()) {
            viewModel.loadOpportunity(
              jobId = jobId,
              attemptNumber = attemptNumber,
              // The push does not carry a friendly service label and inventing one would put words in
              // the customer's job description; the offer card shows the job id until a job load fills
              // in the real title.
              serviceLabel = jobId
            )
          }
        }
      }
      val themeMode by viewModel.themeMode.collectAsStateWithLifecycle()
      val isOnboardingCompleted by viewModel.isOnboardingCompleted.collectAsStateWithLifecycle()
      val isSessionRestored by viewModel.isSessionRestored.collectAsStateWithLifecycle()

      SkillsExchangeTheme(themeMode = themeMode) {
        Surface(modifier = Modifier.fillMaxSize()) {
          if (showIntro) {
            AppIntro(isLoading = !isSessionRestored, onFinished = { showIntro = false })
          } else if (!isSessionRestored) {
            Box(
              modifier = Modifier.fillMaxSize(),
              contentAlignment = Alignment.Center
            ) {
              Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                CircularProgressIndicator(color = SignalBlue)
                Text(stringResource(R.string.app_loading), modifier = Modifier.padding(top = 12.dp))
              }
            }
          } else if (isOnboardingCompleted) {
            MainScreen(viewModel = viewModel)
          } else {
            OnboardingScreen(
              viewModel = viewModel,
              onOnboardingComplete = {
                // State change automatically renders MainScreen
              }
            )
          }
        }
      }
    }
  }

  /**
   * MATCH-011: a notification tapped while the app is already open arrives here.
   *
   * `singleTop` in the manifest means the same Activity is reused, so `onCreate` never runs again and
   * the Intent replacement is the only signal that an offer is waiting.
   */
  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    notificationIntent = intent
  }

}

