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
import com.example.ui.components.AppIntro
import com.example.ui.screens.MainScreen
import com.example.ui.screens.OnboardingScreen
import com.example.ui.theme.SignalBlue
import com.example.ui.theme.SkillsExchangeTheme
import com.example.ui.viewmodel.SkillsExchangeViewModel

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // C2-1: Firebase Phone Auth needs a live Activity for its Play-Integrity/reCAPTCHA
    // fallback. Registering here is what allows real SMS code verification to run instead of
    // the previous placeholder that accepted any six-digit code.
    FirebaseService.attachPhoneAuthActivity(this)
    enableEdgeToEdge()
    setContent {
      var showIntro by rememberSaveable { mutableStateOf(true) }
      val viewModel: SkillsExchangeViewModel = viewModel()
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

  override fun onDestroy() {
    // C2-1: never keep a destroyed Activity referenced by the phone-auth holder.
    FirebaseService.detachPhoneAuthActivity(this)
    super.onDestroy()
  }
}

