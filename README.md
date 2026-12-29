# Skills Exchange

A hyperlocal peer-to-peer services marketplace Android app for East African urban centers (Uganda, Kenya, Tanzania, Rwanda). Connects nearby residents with verified local workers for home repairs, maintenance, technical tasks, personal services, and recurring contracts.

## Project status

> **Pre-production. Not release-ready.** An independent assessment on 2026-11-19 found build-blocking source defects, world-readable job/chat documents, a committed third-party API key, and unverified payment/SOS completion paths. See [`PRODUCTION_READINESS.md`](PRODUCTION_READINESS.md) and [`ASSESSMENT_REPORT.md`](ASSESSMENT_REPORT.md) before attempting a build or release. This README documents intended behaviour, not certified behaviour.

## Tech Stack

- **Language**: Kotlin
- **UI**: Jetpack Compose
- **Architecture**: MVVM with Repository pattern
- **Local Database**: Room
- **Backend**: Firebase (Firestore, Auth, Storage, Cloud Messaging)
- **Serverless**: Firebase Cloud Functions
- **Payments**: The Kampala pilot defers provider APIs, escrow/fund holding, automated collection verification, refunds and payouts. Android MoMo initiation currently fails closed; no live collection or production escrow acceptance is established. Airtel Money and card are not offered in the app.
- **Maps**: Google Maps Android SDK
- **AI**: Gemini 2.0 Flash (audio transcription, search grounding)
- **Build**: Gradle with Kotlin DSL

## Features

> **Status key:** the list below describes intended product behaviour. For what is implemented, tested
> or still missing, read [`docs/traceability.md`](docs/traceability.md); for document precedence, see
> [`docs/DOCUMENT_MAP.md`](docs/DOCUMENT_MAP.md). No feature here is claimed as verified end to end.

- **Unified Account Model**: Single profile supports both Client and Worker modes with seamless switching
- **Client Onboarding**: Phone registration, GPS location detection, manual district correction
- **Worker Verification Pipeline**: Uganda National ID upload, 2 guarantor system, skill qualification evidence
- **125-Service Taxonomy**: Structured service catalog with primary and related additional skill validation
- **Verification Lifecycle**: 48-hour SLA tracking, changes-required resubmission, admin approval queue
- **Worker Training**: 2-3 day rule training with admin activation gating
- **Dual Marketplace**: Nearby worker discovery and open job multi-quote bidding
- **Job Types**: One-time and recurring contracts (Daily, Weekly, Bi-weekly, Monthly, Custom)
- **Kampala pilot payment scope**: retain the existing 10% total worker deduction policy (5% commission + 5% maintenance on labour), but do not claim it is collected. Provider APIs, escrow/fund holding, automated collection verification, refunds and payouts are deferred. The cash option records an agreement only; it is not proof of payment or platform fee collection. Lawful manual handling of the fee for cash jobs remains unresolved pending an owner-approved process and disclosure.
- **Doorstep Security**: Dynamic 4-digit PIN verification, ground proof photos, SOS alerts
- **Real-time Chat**: Firestore chat with phone number masking
- **Offline Support (narrow, and stated as narrow)**: three actions are queued when a Firestore write fails and replayed on reconnect — job mirror, dispute submission and SOS incident. Each drain pass runs in order, retries up to its own cap, and then **dead-letters** the row as `FAILED` rather than deleting it, so nothing is lost silently and nothing is claimed as sent when it was not. The queue is **not** a general offline mode: no screen works offline, reads are not cached for use without a connection, and any action outside those three types is dead-lettered without being executed. Only `job_posts`, `disputes` and `sos_incidents` are mirrored to Firestore at all.
- **Ratings & Reviews**: Worker rating aggregation with district-level privacy
- **Push Notifications**: FCM for job updates, quotes, and verification status; a notification is not payment evidence.

## Prerequisites

- Android Studio (Ladybug or newer recommended)
- JDK 17
- Firebase project with Android app configured
- Google Maps API key
- Gemini API key
- No payment-provider credentials are required for the current no-money Kampala pilot. MTN MoMo collection is not authorized; Airtel Money and card are not integrated or selectable.

## Build & Run

1. Open Android Studio and select **Open**, then choose the project directory
2. Allow Android Studio to sync the project and install dependencies
3. Create a `.env` file in the project root with the client keys (see `.env.example`):
   ```
   GEMINI_API_KEY=your_gemini_api_key
   MAPS_API_KEY=your_google_maps_api_key
   ```
4. Do **not** edit the manifest to add a Maps key. `MAPS_API_KEY` is injected at build time by the Secrets Gradle Plugin into the `${MAPS_API_KEY}` placeholder in `app/src/main/AndroidManifest.xml`. A missing/placeholder key renders the map fallback instead of crashing.
5. Payment-provider configuration is outside the current Kampala pilot. Do not provision provider secrets or enable collection, escrow, refund, or payout paths. The Android Mobile Money initiation path fails closed, and this audit did not run a provider request. Any future provider integration needs separate owner approval and its own sandbox/production acceptance plan; never commit credentials.
6. Connect a physical device or start an emulator with Google Play Services
7. Run the app using the **Run** button or `./gradlew installDebug`

> Build prerequisite: a JDK 17+ and an Android SDK. This repository no longer pins a machine-specific
> JDK or Gradle home - those were removed in R01, so a clean checkout builds on any machine that has the
> toolchain. The remediation environment has neither, so the Android steps above run in GitHub Actions
> rather than locally; `AGENTS.md` section 9 says what that means when you are writing code.

## Project Structure

| Layer | Path |
|---|---|
| UI Screens | `app/src/main/java/com/example/ui/screens/` |
| UI Components | `app/src/main/java/com/example/ui/components/` |
| ViewModel | `app/src/main/java/com/example/ui/viewmodel/` |
| Data (DB) | `app/src/main/java/com/example/data/db/` |
| Remote Services | `app/src/main/java/com/example/data/remote/` |
| Repository | `app/src/main/java/com/example/data/repository/` |
| Utilities | `app/src/main/java/com/example/util/` |
| Cloud Functions | `functions/src/index.ts` |
| Firestore Rules | `firestore.rules` |
| Storage Rules | `storage.rules` |
| Unit Tests | `app/src/test/java/com/example/` |

## Repository review architecture

An independent review programme (2026-11-19) defines 15 specialist reviewers covering architecture, Android client, backend, data, integrations, authentication, security, payments, privacy/KYC, safety/fraud, QA, UI/UX & accessibility, performance/reliability, DevOps/release, and documentation.

| Document | Purpose |
|---|---|
| [`ASSESSMENT_REPORT.md`](ASSESSMENT_REPORT.md) | Investigation findings, complexity classification, risk register, reviewer rationale |
| [`REVIEWER_REGISTER.md`](REVIEWER_REGISTER.md) | Reviewer roster, coverage matrix, gates, status tracking |
| [`REVIEW_PLAN.md`](REVIEW_PLAN.md) | Execution waves, evidence protocol, report template |
| [`PRODUCTION_READINESS.md`](PRODUCTION_READINESS.md) | Per-domain release gates and blockers |
| [`reviewers/`](reviewers/) | One instruction file per reviewer + `reports/` output convention |
| [Kampala 2027-03-22 pilot readiness audit](docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md) | Current dirty-checkout source review and local checks; NO-GO; no device, emulator, deployment, provider, legal or field acceptance |
| [Historical integrated audit](reviewers/reports/INTEGRATED_AUDIT_2026-11-24.md) | Prior supplemental NO-GO snapshot; reviewed source SHA unavailable; not current-checkout validation |

**Review cycle complete (2026-11-19):** all 15 reviews executed against baseline `6b39a10`; **0 PASS / 15 FAIL**. Readiness: 0 of 13 domains. See [`reviewers/reports/`](reviewers/reports/) and [`PRODUCTION_READINESS.md`](PRODUCTION_READINESS.md).

## Development Phases

1. Baseline, Infrastructure & Test Stabilization
2. Security, Document Storage & Database Rule Hardening
3. Unified Account Architecture, Roles & Mode Switching
4. Service Taxonomy & Skill Catalog System (125 Services)
5. Client Onboarding & Location Management
6. Worker KYC Verification & Guarantor Engine
7. Verification Lifecycle, Changes-Required & 48h SLA Tracking
8. Worker Training Tracking & Activation Gating
9. Administrative operations (not approved for operational use): the selected web direction has a limited local read-only prototype and scoped queue callables for engineering review; they do not constitute an approved or deployed operator portal and do not include review, activation, dispute-resolution, or ticket-update workflows. The approved technical specification/access model and named operator authorization remain pending.
10. Core Marketplace, Quotes & Job Types
11. Future Mobile Money Payments & Escrow (deferred for the current Kampala pilot)
12. Location Privacy, Google Maps & AI Services
13. Communication, Safety & Doorstep Safeguards
14. Offline Synchronization & Reliability
15. Production QA & Release Readiness
16. Production Readiness & Security Hardening

## Testing

```bash
# Run unit tests
./gradlew testDebugUnitTest

# Run specific test
./gradlew testDebugUnitTest --tests com.example.ExampleRobolectricTest

# Build debug APK
./gradlew assembleDebug

# Build release APK
./gradlew assembleRelease
```

Cloud Functions tests (pure TypeScript modules; no emulator or network). `npm test` discovers every
`test/*.test.mjs`, so a new suite is picked up without editing a list:

```bash
cd functions
npm test            # unit suites
npm run test:coverage  # same suites with a coverage floor (lines 90, branches 80, functions 90)
```

Callable handlers against the Firestore emulator (needs `firebase-tools`; this is what CI runs):

```bash
cd functions
npm run test:handlers
```

Android unit tests (Robolectric, run on JDK 21 in CI):

```bash
./gradlew :app:testDebugUnitTest
./gradlew :app:jacocoTestReport :app:jacocoTestCoverageVerification
```

> Test counts are deliberately not stated here. They move with every round, and a number in a README
> is a claim nobody re-checks: the current counts are the ones printed by the command you just ran.
> `docs/qa/TEST_STRATEGY.md` lists the suites, the release gates and the coverage floors.

> The assessment sandbox has no JDK/Android SDK, so the Android build is executed by the
> `Android build` GitHub workflow on every push and pull request; that is the evidence for a given
> commit. Historical logs and device screenshots that used to sit in the repository root were removed
> in R11: they described older commits and could not be evidence for this one.

## License

Proprietary - All rights reserved
