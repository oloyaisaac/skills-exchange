# FIRST USER COMPATIBILITY REPORT

**Purpose:** decide whether Device A (previous APK, client) and Device B (updated APK, worker) can
communicate through the existing backend for the first real two-device test.

**Date:** 2026-11-24 · **Branch:** `arena/15535ed2-skills-exchange` · **HEAD:** `6a5e3ff`
**Method:** source inspection of the Android app, `firestore.rules`, and `functions/src/index.ts`.
**No device was connected and no production write was made.** See §6 for what is missing.

---

## 1. Bottom line

**The two devices cannot complete the intended workflow.** Not because of a schema mismatch between
versions, but because **worker job discovery does not exist in this application at all** — in either
version. A worker device never downloads another user's jobs, and the Firestore rules would refuse
the attempt.

Step 4 of your workflow ("worker discovers the job created by my friend") cannot happen.

---

## 2. The version question: there is only one version

Your premise is that Device A has "the previous version" and Device B "the updated version". The
repository does not support that premise:

| Evidence | Value |
|---|---|
| `version.properties` (tracked, the single source of truth) | **`VERSION_CODE=1`, `VERSION_NAME=1.0.0`** |
| Git tags / releases | **none** |
| Build artefacts (`*.apk`) in the repo | **none** |
| Release notes for a prior version | none that describe a second shipped build |

`version.properties` is the only place the version is defined (`app/build.gradle.kts` fails the build
if it is missing), and it has never been incremented. So the repository describes **one** version.

**Therefore I cannot compare "old" against "new" — there is no old.** What I *can* say is that the
workflow fails **even between two instances of the current build**, because discovery is absent from
the current build (see §3). That is a stronger and more useful result: it does not depend on
knowing what is on Device A.

**What evidence is missing, stated exactly:** the `versionName`/`versionCode` on Device A, and
whether Device A's APK was built from this repository at all. `adb shell dumpsys package
com.aistudio.skillsexchange.nxptvq | grep versionName` answers the first half in seconds. Until that
is run, **any claim about Device A's behaviour is a guess** and this report makes none.

---

## 3. The blocking mechanism: discovery is device-local only

### 3.1 Jobs are written to Firestore — that part works

`SkillsExchangeRepository.addJobPost` inserts the job into **Room** (device-local SQLite) and then
calls `firebaseService.syncJobToFirestore(job)`, which does:

```kotlin
db.collection("jobs").document(job.id).set(writable, SetOptions.merge()).await()
```

So the client's job **is** mirrored to `jobs/{jobId}`. Creation-to-Firestore is real.

### 3.2 Nothing ever reads jobs back in bulk

Every Firestore reference to `jobs` in the entire app is a **single-document** access:

| Location | Operation |
|---|---|
| `FirebaseService.kt:558` | `.document(jobId).get()` |
| `FirebaseService.kt:1296` | `.document(job.id).set(...)` (the write above) |
| `FirebaseService.kt:1762` | `.document(jobId).collection("messages")` (chat listener) |
| `FirebaseService.kt:1811` | `.document(jobId).collection("messages").add(...)` |
| `JobProofPhotoUploader.kt:60` | `.document(jobId).get()` |

There is **no** `collection("jobs").whereEqualTo(...)`, no collection listener, no `get()` over a
query, and no function that pulls remote jobs into the local database. Searches for
`syncJobsFromFirestore` / `downloadJobs` / `listenToJobs` / `fetchJobs` return nothing.

Consequence: the worker's `job_posts` table only ever contains jobs **the worker's own device
created**, plus jobs assigned to that worker.

### 3.3 What the worker's home screen actually queries

```sql
SELECT * FROM job_posts
WHERE status IN ('POSTED','QUOTING')
   OR postedByUid = :viewerUid
   OR assignedProviderUid = :viewerUid
   OR postedByUid IS NULL
ORDER BY createdTimestamp DESC LIMIT 200
```

This is **Room — the local database**, not Firestore. `status IN ('POSTED','QUOTING')` would match
the friend's job if it were present locally, but nothing ever puts it there.

### 3.4 The security rules would block discovery anyway

`firestore.rules:654-664`:

```
match /jobs/{jobId} {
  allow read: if isAdmin() ||
    (isAuthenticated() && (
      resource.data.postedByUid == request.auth.uid ||
      resource.data.assignedProviderUid == request.auth.uid ||
      resource.data.assignedProviderId == request.auth.uid
    ));
```

A worker may read a job **only if already assigned to it**. The rules comment states it outright:
*"Clients must filter by postedByUid/assignedProviderUid (an unfiltered collection listen is denied)."*

So even if a discovery query were written, it would be denied. Discovery would require **both** a
client-side query **and** a rules change — and rules changes are out of scope for this milestone.

### 3.5 Quotes never leave the device

`submitQuoteInternal` writes only to Room:

```kotlin
db.jobQuoteDao().insertQuote(quote)
db.chatMessageDao().insertMessage(...)
```

There is **no Firestore quotes collection** anywhere in the app (`grep '"quotes"'` → 0 hits). The
client reads quotes via `jobQuoteDao().getQuotesForJob(jobId)` — its own local table. The client would
only ever see a quote the client's own device wrote, which never happens.

**Therefore step 6 → 7 of your workflow (worker submits quote, client receives it) is also blocked.**

### 3.6 The system message overstates what happens

On creation the app inserts a system chat message: *"Job request … broadcasted to verified local
$category specialists in $district."* No broadcast occurs. The message is cosmetic text, not
evidence of delivery, and should not be read as a notification having been sent.

---

## 4. Compatibility table

| Contract | Client (Device A) | Worker (Device B) | Compatible? |
|---|---|---|---|
| Application ID | `com.aistudio.skillsexchange.nxptvq` | same | **YES** (single build) |
| Firebase project | `skills-exchange-f9189` (`google-services.json`) | same | **YES** |
| Auth provider | Firebase Auth (Phone OTP / Google) | same | **YES** (shared project) |
| Collection `jobs` | writes `jobs/{id}` via `set(merge)` | never queries it | **write yes / read no** |
| `JobPostEntity` fields | title, category, description, budget, urgency, district, latitude/longitude, postedByUid, status, … | identical model | **YES** |
| Job status values | `Requested, Accepted, In Progress, Review, Completed` (entity comment) **but** DAO filters `POSTED`,`QUOTING` | same | **INCONSISTENT — see risk 5.1** |
| `postedByUid` ownership | authoritative, required on create | — | YES |
| Rules: job read | owner / assigned provider / admin | worker is neither at first | **NO — read denied** |
| Quotes | Room only | Room only | **NO — never shared** |
| Chat | `jobs/{id}/messages` in Firestore | same | YES, **but only after assignment** |
| Notifications | FCM token held client-side | same | **NO — nothing targets a worker for a new job** |

---

## 5. Specific risks

**5.1 — Job status vocabulary is inconsistent, and it is worse in Firestore than locally.**

*Locally it is fine.* `addJobPost` stores `status = "Requested"`, and `getJobsVisibleTo` filters
`status IN ('POSTED','QUOTING')` — but the same predicate also matches `postedByUid = :viewerUid`,
so **the creator always sees their own job**. No defect there. (I initially wrote that this was
broken; that was wrong, and the correction is recorded here rather than quietly removed.)

*In Firestore it is broken.* `JobStatusVocabulary.firestoreValue` maps the local status
`Requested`/`POSTED` → **`"REQUESTED"`**, and that is what `syncJobToFirestore` writes. But the
backend dispatch job queries for a different word:

```ts
// functions/src/index.ts:6957-6960
.collection("jobs")
  .where("dispatchEnabled", "==", true)
  .where("status", "==", "POSTED")     // ← the app writes "REQUESTED"
  .limit(50)
  .get();
```

The app writes `"REQUESTED"`; the dispatcher looks for `"POSTED"`. **They never match.**
`firestore.rules:676` and `:720` also speak in `REQUESTED`/`QUOTED`, confirming the app's vocabulary
is the intended one and the dispatcher's `"POSTED"` is the outlier.

**Compounding it: `dispatchEnabled` is never written by the app at all.** It is only ever read
(`FirebaseService.kt:567  doc.getBoolean("dispatchEnabled")`), and the sync payload's key list
contains no `dispatchEnabled` field. The query requires `dispatchEnabled == true`, so it matches
nothing on two independent counts.

**5.2 — A worker cannot be assigned without being discovered.** Assignment (`assignedProviderUid`) is
the only thing that would make a job readable to a worker, and assignment requires discovery first.
This is circular by construction.

**5.3 — Silent divergence on a denied write.** `syncJobToFirestore` returns `false` on a rules
rejection and logs `Firestore sync job REJECTED`. The caller uses it only to decide whether to upload
photos; the job stays in Room and the UI shows success. A rules-denied job creation would look like a
successful publish.

**5.4 — No cross-device test has ever been run.** All prior verification in this repository is
unit/emulator tests. Nothing demonstrates two devices sharing state.

**5.5 — Two-account collision on one device is impossible** (good): each device signs in with its own
account, and `postedByUid` is server-validated on create, so the client cannot forge ownership.

---

## 6. What was not inspected, and why

| Item | Status |
|---|---|
| The actual APK on Device A | **NOT INSPECTED** — no device connected, no `adb`, no APK in the repo |
| Version name/code on Device A | **UNKNOWN** — one `adb dumpsys` command would settle it |
| Whether Device A was built from this repo | **UNKNOWN** |
| Any production Firestore data | **NOT READ** — no credentials used, and reading it was out of scope |
| Real-device behaviour of either build | **NOT TESTED** |

I have not guessed Device A's behaviour. Because discovery is missing from the *current* source, the
conclusion holds regardless of what Device A is — but that reasoning is explicitly an inference about
the shared backend contract, not an inspection of Device A.

---

## 7. What would have to change for the workflow to work

Recorded for planning only — **not implemented, not approved, out of scope for this milestone**:

1. A worker-side discovery query over `jobs` filtered by category/district/status, with pagination.
2. A `firestore.rules` change to permit an authenticated worker to read *open* jobs (today denied).
3. Quotes persisted to Firestore (e.g. `jobs/{jobId}/quotes/{id}`) with rules for both parties.
4. A notification path that targets eligible workers for a new job.
5. Reconciliation of the status vocabulary (`Requested` vs `POSTED`).

Items 1–4 are backend + rules changes. None of them is a UI redesign, but all of them are product
decisions for you, not something to slip into a verification milestone.
