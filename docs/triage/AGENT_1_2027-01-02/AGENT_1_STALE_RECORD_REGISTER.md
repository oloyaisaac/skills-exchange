# Agent 1 — Stale and misleading PRD record register (2 January 2027 allocation)

**Scope:** the 56 story IDs allocated to Agent 1. Nothing outside that set is assessed here.

**Why this document exists.** During source-to-acceptance tracing, a material number of the
assigned stories turned out to be **already implemented in current source while `prd.json` records
them as untouched**, or to carry a stated premise that current source contradicts. Two other agents
are working on this same branch against the same `prd.json`. If they trust these records, they will
re-implement working code — which is the defect class this repository already names and pays for
(see the `MSG-001` note in `prd.json`: *"a feature whose implementation exists and whose call site
was never connected"*).

**What this document is not.** It is not a status change. Agent 1 changed **no** `prd.json` field,
status, history or ordering. `prd.json` at the end of this work hashes to
`440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e`, identical to the audit
reference and to the pre-work snapshot. Correcting the records is a separate, owner-controlled
action — see "Recommended record corrections" at the end.

**Evidence class.** Every row below is **source inspection** (paths and line numbers, reproducible
with the command shown). Source present is not deployment, Emulator, device or provider evidence.
No row here promotes a story to `DONE`.

---

## 1. `verification_note` says "Not started / no X exists" — but X exists

These three notes are factually false against current source. They are the highest-risk records in
the allocation, because they read as an invitation to build from scratch.

| ID | Recorded note (verbatim) | Current source | Reproduce |
|---|---|---|---|
| `REM-141` | *"Not started. No favourites collection or UI exists."* | `functions/src/savedWorkers.ts` (153 lines), `functions/test/savedWorkers.test.mjs` (134 lines), callables at `functions/src/index.ts:17088`–`17190` over `saved_workers/{ownerUid}__{providerId}`, Android `ui/components/SavedWorkersSheet.kt` + `MainScreen.kt` + `SkillsExchangeViewModel.kt`, strings in `values` and `values-sw`. | `ls functions/src/savedWorkers.ts && grep -n "savedWorkerId" functions/src/index.ts` |
| `REM-142` | *"Not started. No referral entity, code or reward path exists."* | `functions/src/referrals.ts` (262 lines) + `functions/test/referrals.test.mjs` (236 lines); `referral_codes`, `referral_code_index`, `referral_attributions` at `functions/src/index.ts:16960`–`17070`; Android `ui/components/InviteFriendsSheet.kt`. Reward *amounts* are deliberately unconfigured. | `ls functions/src/referrals.ts && grep -n "referral_attributions" functions/src/index.ts` |
| `REM-143` | *"Not started. No worker analytics surface exists."* | `functions/src/workerPerformance.ts` (201 lines) + `functions/test/workerPerformance.test.mjs` (222 lines); `functions/src/index.ts:13633`; Android `ui/screens/MainScreen.kt`, `ui/viewmodel/SkillsExchangeViewModel.kt`, `ui/components/InteractiveMapView.kt`. | `ls functions/src/workerPerformance.ts && grep -n "workerPerformance" functions/src/index.ts` |

---

## 2. The story's stated premise is contradicted by current source

Here the description (the acceptance premise) no longer describes the code. The stories may still be
open for *evidence* reasons, but the gap they name has moved or closed.

| ID | Recorded premise (verbatim, abridged) | What the source shows | Reproduce |
|---|---|---|---|
| `REM-127` | *"Reviews run worker-to-resident only, so a resident's behaviour is unrated."* | **Two-way rating is implemented.** `functions/src/ratingsCore.ts:93` — "Only the resident and the worker on a job can rate each other"; `reviewRating` derives the rater's side from the job document and assigns the subject to `assignedProviderUid` (worker) **or** `postedByUid` (resident). One rating per job **per direction** via `ratingDocumentId(jobId, raterUid)`. Transactional callable at `functions/src/index.ts:10230`; `index.ts:11738` states "`submitRating` lets either party rate the other after a job". | `sed -n '85,120p' functions/src/ratingsCore.ts` |
| `REM-145` | *"Operator entries in the drawer are gated by a host boolean, not by a capability check."* | **The capability model now exists.** `app/src/main/java/com/example/data/remote/AdminCapability.kt` opens: "The console used a single boolean. `isAdminUnlocked` was true for a `support_officer` and for a `super_admin` alike" and defines 28 wire-named capabilities matching the server's table, with a test asserting the two agree. `AdminQueueSheet.kt` / `AdminSosDeskSheet.kt` now take `canReviewVerification`, `canSuspendUser`, `canReadIncidents`, `canInvestigateIncidents` alongside the flag. `NavigationDrawer.kt` renders **no** operator entries at all (D-87 made Android customer/worker-only), so the drawer-nozzle the story describes no longer exists. | `sed -n '1,45p' app/src/main/java/com/example/data/remote/AdminCapability.kt` |
| `REM-059` | *"No telemetry SDK is present."* | **Crash reporting is implemented.** `app/build.gradle.kts:282` adds `firebase-crashlytics`, `:12` applies the plugin; `app/src/main/java/com/example/util/CrashReporting.kt` wraps the SDK behind a null-safe `CrashSafeReporting` used at 48 call sites; `MainActivity.kt:42` records that collection stays off until opt-in. ANR and performance telemetry genuinely remain absent, and the build file states a deliberate privacy reason for not adding an analytics collector. | `grep -n crashlytics app/build.gradle.kts && sed -n '1,40p' app/src/main/java/com/example/util/CrashReporting.kt` |
| `REM-007` | *"R8 disabled, keystore absent, and large build artefacts are committed."* | `app/build.gradle.kts:79` `isMinifyEnabled = true`; `:58` a `signingConfigs` block, applied at `:82`. **No** keystore, `.jks`, `.apk` or `.aab` is tracked, and `.gitignore` covers `*.jks`, `*.keystore`, `my-upload-key.jks`, `local.properties`, `.env`. | `grep -n "isMinifyEnabled\|signingConfig" app/build.gradle.kts && git ls-files | grep -Ei "keystore\|\.jks\|\.apk\|\.aab"` |
| `REM-008` | *"16 production advisories and a Node 18 engine…"* | Node engine is now `22` (`functions/package.json`). Fresh `npm audit --omit=dev` in `functions/` reports **8 moderate** advisories (down from 16), all via `@google-cloud/storage → retry-request → teeny-request`. | `cd functions && npm audit --omit=dev` |
| `REM-017` | *"App Check is declared but never initialised or enforced; callables are unthrottled."* | `functions/src/appCheck.ts:12` `APP_CHECK = { enforceAppCheck: true }`; `:19` `withAppCheck` is applied by `callable()`/`providerCallable()` in `runtime.ts`, which every callable uses. `rateLimit` appears 30× in `index.ts` and `functions/src/rateLimit.ts` exists. | `sed -n '1,25p' functions/src/appCheck.ts && grep -c rateLimit functions/src/index.ts` |
| `REM-034` | *"`dispatchEmergencySosAlert` logs and returns SENT without sending."* | `functions/src/sosDispatch.ts` (103 lines), `sosDispatchClaim.ts` (65), `sosIntake.ts` (56), with tests (114 / 76 / 96 lines). | `ls functions/src/sos*.ts functions/test/sos*.mjs` |
| `REM-035` | *"No `admin.messaging` send exists and SOS is silent when no profile resolves."* | `functions/src/pushDelivery.ts`, `sosStatus.ts` (210 lines), plus tests; escalation state modelled in `sosStatus.ts`. | `ls functions/src/pushDelivery.ts functions/src/sosStatus.ts` |
| `REM-038` | *"No rate limit, duplicate suppression or admin action log."* | `functions/src/sosAbuse.ts` (221 lines) + `functions/test/sosAbuse.test.mjs` (284 lines) cover throttling and duplicate suppression. | `ls functions/src/sosAbuse.ts functions/test/sosAbuse.test.mjs` |
| `REM-027` | *"No refund function or callable exists."* | The refund **policy** is implemented as pure, reservation-bound functions across seven modules (`refund.ts`, `refundEscrowEffect.ts`, `refundProviderOutcome.ts`, `refundProviderRequest.ts`, `refundReceiptCommit.ts`, `refundReservation.ts`, `refundStatus.ts`) with tests. The provider call is correctly gated. | `ls functions/src/refund*.ts` |
| `REM-047` | *"33 money fields use Double."* | A dedicated migration exists: `app/src/main/java/com/example/data/db/MoneySchemaMigration.kt` with `toMinorUnitsExact(amount: Double): Long?`. Residual `Double` money-shaped fields remain (`FirebaseService.kt:6032`, `MoMoPaymentService.kt:11,23,55`), so this is **partial**, not closed. | `grep -n toMinorUnitsExact app/src/main/java/com/example/data/db/MoneySchemaMigration.kt` |
| `REM-049` | *"List queries use SELECT * without LIMIT and chat history is unpaginated."* | 109 `limit(` call sites in `index.ts`; validated server cursor for chat history at `index.ts:4832`–`4836`; D-2026-11-24-78 records server cursor history and bounded governed exports. | `grep -c "limit(" functions/src/index.ts` |
| `REM-056` | *"Text runs 8–11sp and all copy is inline English."* | Localisation has started: `app/src/main/res/values` **and** `app/src/main/res/values-sw` exist with shared keys. Typography remains open (needs rendering to judge). | `ls app/src/main/res | grep values` |
| `REM-011` | *"The Africa's Talking key ships in the APK and OTP runs from the device."* | No provider key material in any tracked non-documentation source (`git grep` returns only the audit CSV quoting this story's text). No `.env`, keystore or service-account file tracked. OTP is server-side: `functions/src/otp.ts`, driven from `app/.../PhoneVerificationService.kt`. **Rotation is still unverified** — see §4. | `git grep -l -iE "AT_API_KEY\|africastalking" -- . ':!*.md' ':!*.json'` |
| `REG-004` | *"Worker Profile Photo (Future)"* | Photo capture and a governed public projection exist: `ui/components/PublicProviderProfileEditor.kt`, `AccountCenterSheets.kt`, `ui/screens/ProofPhotoCapture.kt`, `data/remote/PublicProviderDirectory.kt` (`photoStoragePath`). | `grep -n photoStoragePath functions/src/publicProviderDirectory.ts` |
| `COMM-002` | *"…must audit and safely remove all relevant Community code. Do not remove Community during this documentation task."* | The removal has already been performed: `app/src/main/java/com/example/data/db/AppDatabase.kt:399` carries the migration "COMM-002: Community feature removal — drop the neighborhood_posts table". Remaining `community` matches are unrelated (a training-module description, a guarantor role label). | `grep -n "COMM-002" app/src/main/java/com/example/data/db/AppDatabase.kt` |
| `REM-053` | *"No contract tests; Maps uses DEFAULT_MAPS_API_KEY."* | Partly closed: `app/build.gradle.kts:381` still returns the placeholder, **but** `:462` refuses a release bundle when the key is that default unless `allowMissingMapsKey` is set. Provider retry/webhook scaffolding exists (`providerRetry.ts`, `webhookAuth.ts`). | `sed -n '375,385p;458,466p' app/build.gradle.kts` |

---

## 3. Premises the trace **confirmed** (do not "fix" these records)

Recorded here so a later agent does not assume the whole register is stale.

| ID | Premise | Confirmation |
|---|---|---|
| `REM-124` | No `PAUSED` state | `functions/src/jobTransitions.ts:35`–`49` declares exactly 13 states; `PAUSED` absent; `TRANSITIONS` (`:66`–`80`) has no pause edge. Parity-guarded against Kotlin `JobStatus.validTransitions`. |
| `REM-126` | Suspension is keyed on UID, not the number | No `phoneHash` / `suspended_phone` / `suspendedNumber` / `numberSuspension` anywhere in `functions/src`. |
| `REM-129` | No Room↔Firestore conflict test | No such test exists; the behaviour lives only in comments. |
| `REM-130` | Notifications have no outbox/history | `functions/src/pushDelivery.ts` is 21 lines: `privatePushEnvelope` and `registrationEvidence` only. No ledger, no history. |
| `REM-131` | No appointment entity | `appointment` matches nothing in `functions/src` except a flag name in `featureFlags.ts`. |
| `REM-133` | No minimum supported version | `minSupportedVersion` / `minimumVersion` / `minClientVersion` / `forceUpdate` / `updateRequired`: no match in `functions/src`. |
| `REM-134` | No server-side analytics | `analytics` matches nothing in `functions/src`. |
| `REM-135` | Bug report cannot carry a screenshot | Confirmed — and it is a **recorded decision**, not an oversight: `functions/src/bugReporting.ts:25` "No screenshot upload, no logcat dump, no 'attach everything'." |
| `REM-136` | No scheduled start | `scheduledFor` / `scheduled_start` / `desiredDate` / `preferredDate` / `scheduleAt`: no match in `functions/src`. |
| `REM-138` | Profession is not a first-class record | `professionId` / `professional_profile`: no match. |
| `REM-139` | No remote catalogue | Correct as written: `functions/src/publicServiceTaxonomy.ts:1` is `/* Generated from app/src/main/java/com/example/data/db/ServiceTaxonomy.kt. */` — a build-time static mirror, not a server-authoritative catalogue. |
| `REM-140` | No per-service location limits | `publicProviderDirectory.ts:45`–`116` bounds a provider-level `serviceArea` label list (max 8); there is no per-service travel limit. |
| `REM-058` | 0 `testTag` | `testTag` count across `app/src/main/java` is **0**. |

---

## 4. Correct but *unverifiable from this environment* — not stale

`SEC-003`, `SCN-003`, `SCN-008`, `REM-125`, `REM-128`, `REM-144`, `REM-132`, `REM-141`,
`REM-142`, `REM-143`, `REM-145`, `REM-014`, `REM-017`, `REM-034`, `REM-035`, `REM-038`, `REM-049`,
`REM-061`, `REM-063`, `REG-004`, `REM-047`, `REM-056`, `REM-057`, `REM-065`, `REM-007`,
`REM-027`, `PAY-005`.

For these, source exists and is wired; the acceptance evidence needs the Firebase Emulator,
an Android/JDK toolchain, a device, a provisioned operator, or a live provider. Their PRD statuses
should stay exactly where they are.

**`REM-011` deserves a separate warning.** The source-side exposure is closed, but the credential
must be **revoked and reissued in the provider console**, and that has not been done or verified.
Git history is a single squashed import commit (`git log --oneline` returns one entry), so past
exposure cannot be reconstructed from history here either. Do not describe `REM-011` as resolved.

---

## 5. Recommended record corrections (owner action — Agent 1 did not perform these)

Deliberately left undone. `prd.json` is the highest-collision file on a branch with three concurrent
agents, the standing rule is to preserve every existing field and history, and a bulk rewrite is
explicitly forbidden. Each item below should be applied by whoever owns the PRD, one row at a time,
with the evidence recorded rather than the status quietly flipped.

1. **Correct three false notes, status unchanged:** `REM-141`, `REM-142`, `REM-143` — replace
   "Not started. No … exists." with the file list in §1 and an explicit
   *"source present, device/Emulator evidence outstanding"* qualifier.
2. **Re-scope four premises:** `REM-127` (two-way rating is implemented; the open question is whether
   a *resident's* aggregate reaches a worker's UI), `REM-145` (capability model landed; reconcile with
   D-87, since Android no longer renders operator destinations), `REM-059` (crash reporting landed;
   ANR/perf and a second collector remain, gated on a privacy disclosure), `REM-134` and `REM-132`
   (operator surfaces, D-87-gated).
3. **Update five stale measurements:** `REM-008` (16 → 8), `REM-007` (R8 now enabled, no artefacts
   tracked), `REM-011` (source clean, rotation outstanding), `REM-058` (record `testTag` = 0 as
   re-measured today), `REM-047` (migration module exists; residual fields named).
4. **Resolve one decision conflict before any code:** `REM-135` asks for screenshot attachments;
   `bugReporting.ts:25` records a privacy reason for refusing unattributable blobs. Whichever
   governs should be written down, because building the feature without it overrides a recorded
   stance, and closing the story without it leaves the request unanswered.

---

**Integrity statement.** No `prd.json` byte was changed by Agent 1
(`sha256 440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e`, before and after).
No story status was promoted. No claim of Emulator, Android, device, provider, deployment, legal,
staffed-operator or field verification is made anywhere in this register.
