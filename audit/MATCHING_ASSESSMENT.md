# MATCH-001 — Architecture assessment: intelligent matching and dispatch

**Date:** 2026-11-24 · **Target:** `main` at `c8de31c` · **Status:** ASSESSMENT COMPLETE, no implementation started

This document answers the 15 questions the brief requires before any code is written. Every claim
below cites a file and, where it matters, a line. Where I could not verify something I say so instead
of assuming it.

---

## 1. Existing application architecture

Native Android, Kotlin, single module (`app`), plus a Firebase backend.

- **Local-first.** Room is the read path for the UI. `app/src/main/java/com/example/data/db/Entities.kt`
  defines `JobPostEntity`, `ServiceProviderEntity`, `UserProfileEntity`, `ChatMessageEntity`. The
  database is at **schema v34** with a migration chain tested v11→v34 (`DatabaseMigrationChainTest`,
  1016 lines).
- **Firestore is a mirrored projection, written by the client.** `FirebaseService.syncJobToFirestore`
  (≈line 960) and `syncProviderToFirestore` (line 1029) push a `mapOf(...)` per entity. There is no
  generic sync engine; each entity has a hand-written map.
- **Cloud Functions (TypeScript, `functions/src/`)** are the trusted boundary for money, identity and
  admin actions. 45 callables; `check_function_runtime.mjs` enforces a runtime preset and App Check on
  every one.
- **ViewModels** (`SkillsExchangeViewModel`, ~2900 lines) orchestrate repository + Firebase.

## 2. Existing job creation workflow

1. Resident composes a job in the UI. `JobPostEntity` carries `category`, `district`,
   `streetAddress`, `apartmentSuite`, `landmarkDirections`, `budget`, `urgency`, `photos`.
2. `syncJobToFirestore` writes `jobs/{id}` with `status` mapped through `JobStatusVocabulary`
   (client value `REQUESTED`).
3. `firestore.rules` `allow create` requires `status == 'REQUESTED'`, `escrowStatus == 'QUOTE_PENDING'`,
   `postedByUid == request.auth.uid`, and refuses any client-supplied `activeCollectionId`.
4. A Firestore `onCreate` trigger, `onJobCreated` (`functions/src/index.ts:1916`), fires the alert path
   described in §7.

## 3. Existing worker verification workflow

Genuine, server-gated, and **not** to be replaced.

- `worker_kyc` holds the decision (`F-20.1`). `ServiceProviderEntity.kycStatus` is `UNVERIFIED` by
  default; an earlier version seeded `APPROVED` and certified eight invented people as ID-verified —
  that is fixed and commented in `Entities.kt`.
- `setWorkerActivationStatus` (`index.ts:2354`) is **admin-only**, requires
  `kycStatus == APPROVED` **and** completed training, and sets `isActivated`.
- `firestore.rules` `match /providers/{providerId}` allows a worker to write **only**:
  `['id','name','tagline','category','neighborhood','hourlyRate','isVerifiedResident','bio','skillsCsv']`.
  `isActivated`, `kycStatus`, `dispatchTopic`, `rating` and `completedJobsCount` are server-owned.

**Any matching design must treat `isActivated` + `kycStatus` as the eligibility gate and must not add a
way to write them.**

## 4. Existing worker availability implementation

**Does not exist.** No `isAvailable`/`available` field on `ServiceProviderEntity`, no toggle in the
worker dashboard, no Firestore field. Grep for `isAvailable` across `app/src` and `functions/src`
returns nothing.

This is the single largest genuinely-missing piece, and it is a prerequisite for dispatch: without an
explicit opt-in, "available" can only be inferred, and inferring it is how workers get tracked without
consent.

## 5. Existing location implementation

`app/src/main/java/com/example/util/LocationHelper.kt` (172 lines) — **reusable, and the right thing to
build on**.

- `hasLocationPermission(context)`
- `getCurrentLocation(context, onSuccess, onError)` → `DeviceLocationResult(latitude, longitude,
  neighborhoodName: String?, accuracy, isRealGps)`
- `resolveNeighborhoodName(context, lat, lng)` — Android `Geocoder`
- `openLocationSettingsIntent(context)`

`DeviceLocationResult.neighborhoodName` is **deliberately nullable**: a real fix and a resolvable place
name are different facts, and conflating them once produced a fabricated "Sunnyside District"
(R13-P2-01). Any matching code that needs a district must handle `null`.

`ServiceProviderEntity` already has `latitude`, `longitude`, `neighborhood`. There is **no**
`geohash`, **no** `locationUpdatedAt`, and **no** periodic tracking. `ACCESS_FINE_LOCATION` is
declared in the manifest.

`LOC-001`…`LOC-005` in `prd.json` cover client location onboarding and are marked `UNVERIFIED`; they
describe *customer* location, not worker tracking.

## 6. Existing job assignment mechanism — the critical question

The brief asks for the exact operation that assigns a worker. There are **two distinct things**, and
conflating them would be the mistake the brief warns about.

### (a) The authoritative assignment of a worker to a job: owner acceptance of a quote

This is **client-authored and rules-gated**, not a Cloud Function.

- `Daos.kt:122` — `assignProvider` is a Room `UPDATE` writing `assignedProviderId`,
  `assignedProviderUid`, `assignedProviderName`, `status`, `escrowStatus`.
- Called from `SkillsExchangeRepository.hireProviderForJob` (line 1045), which **owner-gates** it:
  it resolves the caller's uid and returns `false` unless `job.postedByUid == actorUid`.
- The Room row is mirrored to Firestore by `syncJobToFirestore`.
- `firestore.rules` permits the transition in **Case 1**: `status in ['REQUESTED','QUOTED'] →
  ['QUOTED','ACCEPTED_FUNDED']` **and** `request.auth.uid == resource.data.postedByUid`.

So: the *resident* hires a worker they chose from quotes. Assignment is a status mutation from
`QUOTED` to `ACCEPTED_FUNDED` plus the three `assignedProvider*` fields, in one write, authorised by
ownership.

**There is no server-side "first to accept wins" operation anywhere.** `performEscrowRelease`
(`index.ts:841`) *reads* `assignedProviderUid` to decide who gets paid; it does not assign. The brief
is explicit that reading an assignment field is not assignment, and it is right.

### (b) The existing "dispatch": district-topic broadcast

`onJobCreated` (`index.ts:1916-1973`) on job creation:

1. Queries `providers` where `neighborhood == district` (two spellings, exact + suffixed).
2. `selectSmsRecipients(job, directory)` picks SMS numbers that explicitly opted in and a set of
   district FCM topics.
3. Sends **one FCM message to a district topic** (`"New job near you"`) and/or SMS.

Properties of (b):

- **Broadcast, not selection.** Everyone subscribed to the district topic is reached. Nobody is ranked.
- **No acceptance.** There is no opportunity document, no deadline, no accept/decline.
- **No radius.** The docstring says *"Queries verified workers within 5km radius"* and the
  implementation does no distance calculation at all — it filters by district string. The comment
  describes a system that was never built.
- **No record of who was contacted**, so no dedupe and no way to know whether anyone was reached.

This is the honest statement of the gap: **the repository has proximity-shaped *broadcasting* and no
*dispatch*.** The brief's 16 stories are therefore largely new work, but they must reuse (a) as the
final state to move into, and must replace (b) rather than run beside it.

## 7. Existing notification mechanism

- **FCM**: `SkillsExchangeMessagingService` (Android) + `PushTokenRegistrar`; tokens in DataStore and
  server-side token docs. Backend sends via `admin.messaging()` — `sendEachForMulticast` (line 4151)
  and topic `send` (line 1968).
- **SMS**: Africa's Talking (`AfricaTalkingService`, `smsTransport` in `index.ts`).
- `docs/qa/NOTIFICATIONS.md` documents types and `check_notification_recipient.mjs`,
  `check_notification_read_state.mjs`, `check_notification_vocabulary.mjs` guard parts of it.

Real FCM delivery **has not** been verified in this environment and cannot be — there is no device and
no Firebase project. Any claim otherwise would be false.

## 8. Existing database structures

Firestore collections in use: `jobs`, `providers`, `users`, `worker_kyc`, `worker_stats`,
`momo_transactions`, `momo_payouts`, `payouts`, `disputes`, `ratings`, `chat`, `job_secrets`,
`withdrawals`, `wallet_entries`.

`jobs` fields relevant here (from `syncJobToFirestore`): `id`, `title`, `category`, `description`,
`postedByUid`, `district`, `streetAddress`, `apartmentSuite`, `landmarkDirections`, `budget`,
`urgency`, `status`, `assignedProviderId`, `assignedProviderUid`, `assignedProviderName`,
`escrowStatus`, `grandTotal`, `createdTimestamp`.

**No** `latitude`/`longitude` on a job. The job's location is `district` + free-text address. That is
a real gap: the matching engine cannot compute distance without coordinates.

`worker_stats/{uid}` is maintained by `submitRating` and is **server-authoritative** — the right source
for reliability scoring, and the one place a client cannot inflate.

## 9. Existing security restrictions

- `firestore.rules` is a hand-written state machine. Job updates pin `postedByUid`; `serverOwnedJobFieldsTouched()`
  pins server fields; `jobMoneyPinned()` pins money; each status transition names its actor.
- Provider rows are field-allowlisted (§3).
- Admin SDK functions bypass rules entirely, so each callable does its own auth (`callable()` +
  App Check + `assertSessionNotRevoked` on money paths).
- The rules file carries the comment **"this file is source only — it is NOT deployed"**. That is on
  the release checklist (item 2) and is a blocker for trusting any of the above in production.

## 10. Existing tests and build status

- Backend: `functions/` `npm test` → **405 tests, 405 pass** (after `npm run build`; the suite imports
  compiled `lib/`). 38 test files.
- Rules: `rules-test/` (76 tests) requires the **Firestore emulator**.
- Android: `app/src/test` 91 files, Robolectric.

**What I can run in this sandbox:** the backend suite (verified above — 405/405). **What I cannot:**
the emulator suites (`java` is not installed; the Firebase CLI errors `Could not spawn java -version`)
and any Android build (no JDK, no Gradle, and `dl.google.com` is unreachable). CI is the only source of
Android and emulator evidence.

Design consequence: **all new matching logic must be pure and unit-testable without Firestore**, with
the Firestore seams injected, so that it can be proven here and in CI rather than only asserted.

## 11. Reusable components

| Component | Path | Why it matters |
|---|---|---|
| `LocationHelper` | `app/src/main/java/com/example/util/LocationHelper.kt` | permission check, one-shot fix, nullable place name |
| `ServiceProviderEntity` | `Entities.kt:131` | `latitude`/`longitude`/`category`/`skillsCsv`/`isActivated`/`kycStatus` |
| `hireProviderForJob` | `repository/SkillsExchangeRepository.kt:1045` | the **existing** assignment path and its owner gate |
| `assignProvider` | `Daos.kt:122` | the Room write; the state to converge on |
| `worker_stats` | `index.ts:3261` | server-authoritative reputation |
| `setWorkerActivationStatus` | `index.ts:2354` | the eligibility gate; do not duplicate |
| `onJobCreated` | `index.ts:1916` | the broadcast to replace |
| pure-policy module pattern | `functions/src/escrowRelease.ts` | the house style for testable decisions |

## 12. Missing functionality

1. **Worker availability** — no field, no toggle, no consent record. *(blocks everything)*
2. **Geohash** — absent from `ServiceProviderEntity`, the Firestore provider doc, and all indexes.
3. **Location freshness** — no `locationUpdatedAt`; "nearby" cannot be aged out today.
4. **Job coordinates** — a job has a district string, not a point.
5. **Candidate discovery** — no radius query; the only spatial filter is string equality.
6. **Ranking** — nothing ranks anybody.
7. **Dispatch attempts** — no opportunity document, no deadline, no contacted-worker ledger.
8. **Atomic acceptance** — no server-authoritative "first valid accept wins" (`hireProviderForJob` is
   an owner decision, not a race).
9. **Ordering guarantees for `assignedProvider*` reads** — the field is written by the client, so
   except for the rules Case-1 check there is no server transaction protecting it.

## 13. Potential conflicts

- **`DISP-001`…`DISP-005` already exist and mean _dispute_**. New dispatch stories must not reuse the
  `DISP-` prefix. I will use `MATCH-`.
- `LOC-001`…`LOC-005`, `MAP-001`…`MAP-003` exist and are `UNVERIFIED`; `LOC-005` is explicitly
  "Worker Location Using Device GPS (Future)". New location work must extend these rather than
  duplicate them.
- `onJobCreated` currently broadcasts to a whole district. Running a new dispatcher beside it would
  send every worker two alerts for one job. It must be replaced, not complemented.
- `providers` is field-allowlisted; any new client-written field (e.g. `isAvailable`) requires a
  deliberate rules change **and** a comment explaining who may write it.
- Assignment is a client write gated by rules. Making it server-authoritative changes the trust model
  for one transition; the smallest safe change is to keep the rules path for the owner-hire flow and
  add a **separate, transactional** server path for dispatch acceptance that writes the same fields.

## 14. Recommended implementation approach

1. **Pure decision core first.** A `functions/src/matching/` module of pure functions —
   geohash encode/decode, radius rings, Haversine, eligibility filter, ranking, dispatch group
   selection — with no Firestore import. This is the only part provable in this sandbox, and it is
   also the part where the business rules live.
2. **Availability as explicit consent**, stored as a server-owned field on the provider doc written by
   a callable, not by a client `set`.
3. **Job coordinates** stored on the job at creation (the client already has them from
   `LocationHelper`; `streetAddress` is not a point).
4. **Dispatch attempts** as a `dispatch_attempts/{id}` collection with a `contacted` sub-record per
   candidate, giving the dedupe ledger the brief requires.
5. **Atomic acceptance** as a new callable using `db.runTransaction` that re-validates every condition
   inside the transaction and writes `assignedProvider*` + status + the attempt's `winnerUid`
   together — the same fields the existing owner-hire path writes, so the rest of the app keeps
   working.
6. **Replace** `onJobCreated`'s district broadcast with a call into the dispatcher, so there is one
   notification path.

Sequencing against the brief's stories: MATCH-001 (this document) → MATCH-002 (design + schema) →
MATCH-005/006 (pure eligibility + ranking, testable now) → MATCH-003/004 (location + geohash, needs
rules changes) → MATCH-007/008 (dispatch + atomic acceptance) → MATCH-009…012 (surfaces) →
MATCH-013…016 (security, cost, tests, readiness).

I record one deviation up front: the brief's order puts location (003) before ranking (006). I will
build the **pure** halves of 004/005/006 first because they are the only parts I can execute and
verify here, and defer the Firestore-touching halves behind them. The dependency is documented in
`DECISIONS.md` if approved.

## 15. First incomplete story

**MATCH-002 — matching engine architecture and database design**, then the pure decision core.

Rationale: nothing can be sized before the schema decision (where does `geohash` live, what does a
dispatch attempt contain, which fields are server-owned), and that decision determines every later
rules change. It is also the point at which the availability-consent question must be answered,
because it changes the `providers` allowlist.

---

## Honest limits of this assessment

- I have read the code, not run the app. No Android build, no emulator, no Firebase project exists
  here. Statements about runtime behaviour are statements about source.
- `firestore.rules` is **not deployed**; every rules claim describes intent, not production.
- The four example field names in the brief (`assignedProviderId`, `assignedProviderUid`,
  `assignedProvider`, `assignedWorkerId`) do exist in this repository, but with different roles:
  `assignedProviderId` is the canonical worker id in the rules state machine, `assignedProviderUid` is
  the Firebase UID used for payouts, and `assignedProvider`/`assignedWorkerId` appear only in the
  escrow policy's fallback list (`functions/src/escrowRelease.ts:72-74`) for legacy documents.
