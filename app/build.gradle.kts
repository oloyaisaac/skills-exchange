import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy
import org.gradle.api.tasks.PathSensitivity

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.google.devtools.ksp)
  alias(libs.plugins.roborazzi)
  alias(libs.plugins.secrets)
  alias(libs.plugins.google.services)
  // REM-059: maps an obfuscated release stack trace back to source, and uploads that map at build time.
  alias(libs.plugins.firebase.crashlytics)
  // R11-P2-05: coverage is measured, not assumed. `jacoco` is a core Gradle plugin (no version).
  jacoco
}

android {
  namespace = "com.example"
  compileSdk = 37

  defaultConfig {
    applicationId = "com.aistudio.skillsexchange.nxptvq"
    minSdk = 24
    targetSdk = 36
    // R14-P2-05: version from `version.properties`, overridable per build. A placeholder "1.0"/1 is
    // still a placeholder; what matters is that one file owns it, the format is validated, and CI can
    // stamp a build without editing source.
    versionCode = appVersionCode()
    versionName = appVersionName()

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

    // D1 fix: inject MAPS_API_KEY at build time. An empty/missing key results in the map
    // fallback UI, NOT a crash (MapsApiKeyGuard decides that on the device).
    //
    // REM-053: this used to assign the literal placeholder unconditionally, so the comment
    // above it was the only thing that mentioned `.env` -- a provisioned key in `.env` was
    // silently ignored and the app kept rendering the fallback. It now resolves through the
    // same env -> Gradle property -> `.env` chain as GOOGLE_WEB_CLIENT_ID, and falls back to
    // the placeholder (not empty) so MapsApiKeyGuard's explicit placeholder check is what
    // refuses it. A release build with no key fails at configuration time instead of shipping
    // an app whose map is permanently a fallback card.
    manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey()

    // R06-P2-06: the Google web client id used to be a string literal inside
    // GoogleSignInHelper.kt. It is a project identifier, not a secret, but a literal in source
    // drifts the moment the project changes and cannot be set per build. It now comes from the
    // environment, a Gradle property, or the untracked `.env` file — in that order — and an empty
    // value simply disables the Google button instead of crashing.
    buildConfigField(
      "String",
      "GOOGLE_WEB_CLIENT_ID",
      "\"${googleWebClientId()}\""
    )

  }

  signingConfigs {
    create("release") {
      // R14-P2-05: a missing keystore used to surface as `validateSigningRelease: Keystore file not
      // found` deep in a release build, which reads like a corruption rather than a missing key. The
      // config is now only applied when the key exists, and the task-graph check below refuses a
      // release build without one, with a sentence that says what to do.
      val keystoreFile = releaseKeystoreFile()
      if (keystoreFile.exists()) {
        storeFile = keystoreFile
        storePassword = System.getenv("STORE_PASSWORD")
        keyAlias = "upload"
        keyPassword = System.getenv("KEY_PASSWORD")
      }
    }
  }

  buildTypes {
    release {
      isCrunchPngs = false
      // R07-P2-05: release builds are shrunk and obfuscated. `proguard-rules.pro` keeps Room,
      // Firebase data models and Moshi types, which are the parts reflection/Room rely on.
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      signingConfig = signingConfigs.getByName("release")
    }
  }
  // R14-P2-02: Android Lint is wired into CI (`./gradlew :app:lintDebug`) and its XML report is gated by
  // `scripts/check_lint_report.mjs`. `abortOnError = false` is deliberate: the gate is the script, which
  // can distinguish an allowlisted rule with a written reason from a new error, and which reports
  // warnings without failing on them.
  lint {
    abortOnError = false
    checkReleaseBuilds = false
    xmlReport = true
    htmlReport = true
    xmlOutput = file("build/reports/lint-results-debug.xml")
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
    // R14-P2-02: `minSdk` is 24, but the UI formats times and schedules with `java.time`, which is
    // API 26+. Lint found 54 `NewApi` errors the moment it ran: on Android 7.0/7.1 those calls throw
    // NoClassDefFoundError, so the defect was a crash on devices the app still installs on. Desugaring
    // is the fix that keeps those devices supported, rather than raising minSdk to 26 and dropping them.
    isCoreLibraryDesugaringEnabled = true
  }
  buildFeatures {
    compose = true
    buildConfig = true
  }
  testOptions {
    unitTests {
      isIncludeAndroidResources = true
      // R05: the retry/formatting tests exercise code that calls android.util.Log; the default
      // "not mocked" stubs would throw instead of returning a value.
      isReturnDefaultValues = true
    }
  }

  // R04-P2-01: Room schema export. The JSON Room generates for every version is the contract the
  // migration tests validate against, so it is committed under `app/schemas` and never edited by
  // hand.
  sourceSets {
    getByName("androidTest").assets.srcDir("$projectDir/schemas")
    getByName("test").assets.srcDir("$projectDir/schemas")
  }
}

ksp {
  arg("room.schemaLocation", "$projectDir/schemas")
}

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(17))
    }
}

tasks.withType<Test> {
  // R01-P2-01: one toolchain for compile and tests. Java 11 cannot run Robolectric's
  // Android sandbox (SDK 34+ requires 17), so the whole project pins 17.
  javaLauncher = javaToolchains.launcherFor {
    languageVersion.set(JavaLanguageVersion.of(21))
  }
}

// R11-P2-05: unit-test coverage for the Android client.
//
// The reviewer's finding was that nothing measured how much of the client the JVM tests actually
// exercise, so "the suite is big" stood in for "the suite covers the risk". `:app:jacocoTestReport`
// writes the numbers and `:app:jacocoTestCoverageVerification` fails the build below the floor.
jacoco {
  // 0.8.12 understands Java 21 class files; the Gradle default predates the toolchain.
  toolVersion = "0.8.12"
}

tasks.withType<Test>().configureEach {
  extensions.configure<org.gradle.testing.jacoco.plugins.JacocoTaskExtension> {
    // Without this the agent is never attached and every report would claim 0%.
    isEnabled = true
  }

  // AUDIT-R20: several JVM tests are STATIC assertions that read repository files at runtime
  // (`firestore.rules`, `functions/src/*`, other Kotlin sources, `.env.example`, gradle files) and
  // assert on their text -- e.g. FirestoreUsersReadPrivacyTest, JobSyncPolicyTest,
  // DoorstepPinContractTest, IntegrationHygieneTest. Those files live OUTSIDE the `app` project and
  // are therefore not part of this task's declared inputs by default, so a build cache (CI uses
  // gradle/actions/setup-gradle@v4, remote cache on) can replay a previous test result even though
  // the rules changed. That is a false green for exactly the rules invariants these tests exist to
  // protect.
  //
  // Declaring them as inputs makes a change to any of them invalidate the cached test task.
  inputs.files(
    rootProject.file("firestore.rules"),
    rootProject.file("storage.rules"),
    rootProject.file(".env.example"),
    rootProject.file("firebase.json")
  ).withPropertyName("repoFilesReadByStaticTests").withPathSensitivity(PathSensitivity.RELATIVE)
  inputs.dir(rootProject.file("functions/src"))
    .withPropertyName("backendSourcesReadByStaticTests")
    .withPathSensitivity(PathSensitivity.RELATIVE)
}

fun jacocoClasses(): FileCollection {
  val kotlinClasses = fileTree(layout.buildDirectory.dir("tmp/kotlin-classes/debug").get().asFile)
  val javaClasses = fileTree(layout.buildDirectory.dir("intermediates/javac/debug/compileDebugJavaWithJavac/classes").get().asFile)
  return files(kotlinClasses, javaClasses).filter { file ->
    val path = file.path
    // Generated, not written by hand: no test can meaningfully cover it, and including it would make
    // the number depend on how much code the build generates.
    !path.endsWith("R.class") &&
      !path.contains("/R$") &&
      !path.contains("BuildConfig") &&
      !path.contains("_Factory") &&
      !path.contains("_Impl") &&
      !path.contains("ComposableSingletons") &&
      !path.contains("hilt_aggregated_deps")
  }
}

tasks.register<org.gradle.testing.jacoco.tasks.JacocoReport>("jacocoTestReport") {
  group = "verification"
  description = "Writes unit-test coverage (XML + HTML) for the debug variant."
  dependsOn("testDebugUnitTest")
  classDirectories.setFrom(jacocoClasses())
  sourceDirectories.setFrom(files("src/main/java"))
  executionData.setFrom(files(layout.buildDirectory.file("jacoco/testDebugUnitTest.exec")))
  reports {
    xml.required.set(true)
    html.required.set(true)
    csv.required.set(false)
  }
}

tasks.register<org.gradle.testing.jacoco.tasks.JacocoCoverageVerification>("jacocoTestCoverageVerification") {
  group = "verification"
  description = "Fails when unit-test coverage falls below the floor."
  dependsOn("testDebugUnitTest")
  classDirectories.setFrom(jacocoClasses())
  sourceDirectories.setFrom(files("src/main/java"))
  executionData.setFrom(files(layout.buildDirectory.file("jacoco/testDebugUnitTest.exec")))
  violationRules {
    rule {
      // A floor, not a target: it catches a collapse (a suite that stops running, a module that stops
      // being exercised), and sits below today's measured value so ordinary refactoring stays green.
      // The measured number is published as a CI artifact.
      limit {
        counter = "LINE"
        value = "COVEREDRATIO"
        minimum = "0.20".toBigDecimal()
      }
    }
  }
}

// Configure the Secrets Gradle Plugin to use .env and .env.example files
// to match the convention used in Web projects.
secrets {
  propertiesFileName = ".env"
  defaultPropertiesFileName = ".env.example"
}

googleServices { missingGoogleServicesStrategy = MissingGoogleServicesStrategy.WARN }

// Some unused dependencies are commented out below instead of being removed.
// This makes it easy to add them back in the future if needed.
dependencies {
  // R14-P2-02: the backport that makes `java.time` available on API 24/25 (see compileOptions).
  coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")
  implementation(platform(libs.androidx.compose.bom))
  implementation(platform(libs.firebase.bom))
  // implementation(libs.accompanist.permissions)
  implementation(libs.androidx.activity.compose)
  // implementation(libs.androidx.camera.camera2)
  // implementation(libs.androidx.camera.core)
  // implementation(libs.androidx.camera.lifecycle)
  // implementation(libs.androidx.camera.view)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.datastore.preferences)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  // implementation(libs.androidx.navigation.compose)
  implementation(libs.androidx.room.ktx)
  implementation(libs.androidx.room.runtime)
  implementation(libs.coil.compose)
  // Firebase Firestore & Auth:
  implementation(libs.firebase.firestore)
  implementation(libs.firebase.auth)
  implementation(libs.firebase.storage)
  implementation(libs.firebase.messaging)
  implementation(libs.firebase.functions)
  // REM-059: crash reporting. The dependency is what makes `CrashSafeReporting` (48 call sites)
  // actually protect anything -- until now those call sites scrubbed messages for a reporter that
  // was not on the classpath. Analytics is deliberately NOT added: the privacy notice describes
  // crash reports, and a second collector would need its own disclosure before it shipped.
  implementation(libs.firebase.crashlytics)
  implementation("com.google.android.gms:play-services-auth:20.5.0")
  implementation(libs.firebase.appcheck.recaptcha)
  // R07-P2-04: App Check providers. Both artifacts ship in every variant: the debug provider is only
  // *installed* when BuildConfig.DEBUG, so release code never attests with it.
  implementation(libs.firebase.appcheck.playintegrity)
  implementation(libs.firebase.appcheck.debug)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  // implementation(libs.play.services.location)
  implementation(libs.play.services.maps)
  testImplementation(libs.androidx.compose.ui.test.junit4)
  testImplementation(libs.androidx.core)
  testImplementation(libs.androidx.junit)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  testImplementation(libs.roborazzi)
  testImplementation(libs.roborazzi.compose)
  testImplementation(libs.roborazzi.junit.rule)
  androidTestImplementation(platform(libs.androidx.compose.bom))
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.espresso.core)
  androidTestImplementation(libs.androidx.junit)
  androidTestImplementation(libs.androidx.runner)
  debugImplementation(libs.androidx.compose.ui.test.manifest)
  debugImplementation(libs.androidx.compose.ui.tooling)
  "ksp"(libs.androidx.room.compiler)
  implementation(libs.gson)
}

/**
 * R06-P2-06: resolves `GOOGLE_WEB_CLIENT_ID` without ever embedding a value in the repository.
 *
 * Order: environment variable, Gradle property (`-PGOOGLE_WEB_CLIENT_ID=...`), then `KEY=value` in
 * the untracked `.env` at the repository root. Returns an empty string when nothing is set, which
 * makes `GoogleSignInHelper.isConfigured` false and the button explains why.
 */
/**
 * R14-P2-05: `KEYSTORE_PATH` wins when set (CI points it at a throwaway key), otherwise the
 * conventional root-level upload key.
 */
fun releaseKeystoreFile(): java.io.File {
  val configured = System.getenv("KEYSTORE_PATH")?.trim().orEmpty()
  val path = if (configured.isNotEmpty()) configured else "${rootDir}/my-upload-key.jks"
  return file(path)
}

/** Reads one key from `version.properties`; a missing file is a build error, not a default. */
fun versionProperty(key: String): String {
  val file = rootProject.file("version.properties")
  require(file.exists()) {
    "version.properties is missing: it is the single source of truth for versionCode and versionName."
  }
  val line = file.readLines()
    .map { it.trim() }
    .firstOrNull { it.startsWith("$key=") }
    ?: error("version.properties has no $key= line.")
  return line.substringAfter("=").trim()
}

fun appVersionCode(): Int {
  val raw = System.getenv("VERSION_CODE")?.trim().takeUnless { it.isNullOrEmpty() } ?: versionProperty("VERSION_CODE")
  val code = raw.toIntOrNull()
  require(code != null && code > 0) {
    "versionCode must be a positive integer, got '$raw'. A re-used or zero code is rejected by Play."
  }
  return code
}

fun appVersionName(): String {
  val raw = System.getenv("VERSION_NAME")?.trim().takeUnless { it.isNullOrEmpty() } ?: versionProperty("VERSION_NAME")
  require(Regex("^\\d+\\.\\d+\\.\\d+$").matches(raw)) {
    "versionName must be MAJOR.MINOR.PATCH, got '$raw'."
  }
  return raw
}

/**
 * REM-053: the Maps API key, resolved the same way as the Google web client id.
 *
 * Returns `DEFAULT_MAPS_API_KEY` when nothing is configured rather than an empty string, because
 * `MapsApiKeyGuard` matches that token explicitly and an empty manifest value would be a *different*
 * absence to reason about. `.env.example` ships that token, so an unconfigured checkout behaves
 * exactly as before this change.
 */
fun mapsApiKey(): String {
  val fromEnv = System.getenv("MAPS_API_KEY")?.trim().orEmpty()
  if (fromEnv.isNotEmpty()) return fromEnv
  val fromProperty = (project.findProperty("MAPS_API_KEY") as String?)?.trim().orEmpty()
  if (fromProperty.isNotEmpty()) return fromProperty
  val dotEnv = rootProject.file(".env")
  if (dotEnv.exists()) {
    val line = dotEnv.readLines().firstOrNull { it.trim().startsWith("MAPS_API_KEY=") }
    if (line != null) {
      val value = line.substringAfter("=").trim().trim('"')
      if (value.isNotEmpty()) return value
    }
  }
  return "DEFAULT_MAPS_API_KEY"
}

fun googleWebClientId(): String {
  val fromEnv = System.getenv("GOOGLE_WEB_CLIENT_ID")?.trim().orEmpty()
  if (fromEnv.isNotEmpty()) return fromEnv
  val fromProperty = (project.findProperty("GOOGLE_WEB_CLIENT_ID") as String?)?.trim().orEmpty()
  if (fromProperty.isNotEmpty()) return fromProperty
  val dotEnv = rootProject.file(".env")
  if (dotEnv.exists()) {
    val line = dotEnv.readLines().firstOrNull { it.trim().startsWith("GOOGLE_WEB_CLIENT_ID=") }
    if (line != null) {
      val value = line.substringAfter("=").trim().trim('"')
      if (value.isNotEmpty()) return value
    }
  }
  return webClientIdFromGoogleServices()
}

/**
 * TASK-7: read the web OAuth client id out of the tracked `google-services.json`.
 *
 * The reported "Google sign-in does not work" had a plain cause: every source of the client id above is
 * environment-provided, `.env` is gitignored, and a clean checkout has neither -- so `googleWebClientId()`
 * returned "", `GoogleSignInHelper.isConfigured` was false, and the app showed "Google Sign-In is not
 * configured in this build" on every single install. The feature was not broken; it was never switched
 * on, and nothing in CI noticed because the app compiles perfectly with an empty id.
 *
 * The id was already in the repository. `google-services.json` carries a `client_type: 3` OAuth entry --
 * the WEB client -- and that is exactly the audience an Android ID token must be minted for. It is a
 * project identifier, not a secret (it is sent to Google in every sign-in and is present in the APK
 * either way), which is why R06-P2-06 could move it out of *source* without it needing to be *absent*.
 *
 * The env/property/.env chain still wins, so a second Firebase project can be pointed at without a code
 * change. This is only the fallback that makes the tracked configuration authoritative for a clean
 * checkout.
 */
fun webClientIdFromGoogleServices(): String {
  val file = project.file("google-services.json")
  if (!file.exists()) return ""
  return try {
    val root = groovy.json.JsonSlurper().parse(file) as? Map<*, *> ?: return ""
    val clients = root["client"] as? List<*> ?: return ""
    for (client in clients) {
      val oauthClients = (client as? Map<*, *>)?.get("oauth_client") as? List<*> ?: continue
      for (oauth in oauthClients) {
        val entry = oauth as? Map<*, *> ?: continue
        // client_type 3 is the WEB client. Type 1 is the Android client, whose id must NOT be used as a
        // requestIdToken audience -- Google rejects the exchange, which is the other way this feature
        // fails with a message the user cannot act on.
        if ((entry["client_type"] as? Number)?.toInt() == 3) {
          val id = (entry["client_id"] as? String)?.trim().orEmpty()
          if (id.endsWith(".apps.googleusercontent.com")) return id
        }
      }
    }
    ""
  } catch (error: Exception) {
    // A malformed file is google-services plugin's problem to report, not this function's. Returning ""
    // keeps the Google button disabled with a readable message instead of failing configuration.
    ""
  }
}

// R14-P2-05: a release build without a signing key fails here, at configuration time, with a readable
// message — instead of at `validateSigningRelease` inside a task that has already done work.
gradle.taskGraph.whenReady {
  val wantsRelease = allTasks.any { it.name.contains("Release") }
  // REM-053: a release build must not ship a map that can only ever render the fallback card.
  //
  // This is a *configuration* failure, like the signing check below it, because the alternative is
  // discovering months later that the production app has never shown a map. Debug builds are
  // deliberately exempt: a developer without a key still needs to compile, and the fallback card is
  // the correct behaviour there.
  // The refusal is keyed on producing a DISTRIBUTABLE artefact (a bundle), not on any task whose
  // name contains "Release": CI runs `assembleRelease` as an R8 shrink check and has no key, and a
  // gate that turns the shrink check red every run is a gate somebody deletes. A bundle is what
  // reaches Play, so that is what must not be built without a key. `-PallowMissingMapsKey=true`
  // exists for the one legitimate case -- a size or provenance check on an unsigned bundle.
  val wantsBundle = allTasks.any { it.name.contains("bundleRelease") }
  val allowMissingMapsKey = (project.findProperty("allowMissingMapsKey") as String?) == "true"
  if (wantsBundle && !allowMissingMapsKey && mapsApiKey() == "DEFAULT_MAPS_API_KEY") {
    throw GradleException(
      "MAPS_API_KEY is not set, so this release bundle would ship an app whose map is permanently " +
        "a fallback card. Add MAPS_API_KEY=<your_key> to .env, or set it as an environment variable " +
        "or Gradle property. Debug, unit-test and CI shrink-check builds do not need it; " +
        "pass -PallowMissingMapsKey=true only to check a bundle you are not shipping."
    )
  }
  if (wantsRelease && !releaseKeystoreFile().exists()) {
    throw GradleException(
      "Release signing key not found at ${releaseKeystoreFile().absolutePath}. " +
        "Set KEYSTORE_PATH (and STORE_PASSWORD / KEY_PASSWORD) or place my-upload-key.jks in the " +
        "repository root. Debug and unit-test builds do not need it."
    )
  }
}
