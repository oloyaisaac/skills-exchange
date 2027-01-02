# Photos and File Uploads — every path a file can take

AUDIT-R39. What the app uploads, under whose authority, and which of it can actually be reached
from the UI. Every claim names the file that decides it.

## 1. The five upload functions

Four are in `app/src/main/java/com/example/data/remote/FirebaseService.kt`. `uploadJobPostPhoto` is
declared there and delegates to `JobProofPhotoUploader.upload`, and the bounded read all of them use
is `BoundedImageRead` — both split out under SEC-008 because `FirebaseService` is over the 800-line
budget. The delegation matters for reading this table: the size, type and auth checks for that row
are in `JobProofPhotoUploader`, not in the file that declares the function.

| Function | Path written | Size/type check | Auth check | Call sites |
|---|---|---|---|---|
| `uploadProfilePhoto` | `avatars/{uid}/…` | `image/*`, ≤ 10 MB, bounded read | uid present **and** `uid == userId` | 1 (reachable) |
| `uploadJobPostPhoto` | `jobs/{jobId}/{slot}/…` where slot is `initial_photos`, `before_proof` or `after_proof` (`ProofPhotoPaths`) | `image/*`, ≤ 10 MB, bounded read | signed-in user; `firestore.rules` additionally requires the job document to make them a participant | 3 (reachable): posting photos, and before/after ground proof |
| `uploadGuarantorPhoto` | `users/{uid}/guarantors/…` | slot name must be a known photo slot | uid present **and** `uid == workerId` (**added in R39**) | 1 (reachable via guarantor filing) |
| `uploadQualificationEvidence` | `users/{uid}/certificates/…` | `fileBytes` required for a certificate | uid from `FirebaseAuth` in the caller | 1, **itself unreachable** (§3) |
| `uploadKycDocument` | `users/{uid}/kyc/…` | doc type non-blank | uid present **and** `uid == userId` (**added in R39**) | **0 — dead code** |

The Storage rules that back these are `storage.rules:40-130`: the `users/{userId}/{kyc,guarantors,
certificates,verification}` prefixes are owner-or-admin, `jobs/{jobId}/` is participant-or-admin, and
`avatars/{userId}/` is owner-or-admin. A client that did not check a uid would still be refused by
the rules — which is why defect 3 below was a wrong-error-shape bug, not a disclosure.

## 2. Defects found and fixed in R39

### 2.1 A video upload that uploaded nothing

`uploadQualificationEvidence`'s `VIDEO` branch returned
`"users/$userId/certificates/video_<millis>"` — a well-formed Storage path built from the uid and
a clock reading — **without writing an object**. The caller persists whatever comes back, so a
qualification record held a path pointing at nothing: evidence that looks filed and can never be
opened. The video is a link the worker hosts elsewhere (`videoUrl`), so nothing belongs in Storage;
the branch now returns `null` and stops the caller.

### 2.2 The certificate branch could never succeed

`QualificationEvidenceSheet` (`AccountComplianceDialog.kt`) collected `selectedImageUri` from the
picker and then called `uploadQualificationEvidence(evidenceType = …, videoUrl = …, …)` — supplying
neither `fileBytes` nor anything derived from the URI. The `CERTIFICATE` branch begins
`if (fileBytes == null) return null`, so Submit could never complete and no error was shown. The
sheet now reads the bytes from the picked URI (bounded by `runCatching`, so an unreadable URI fails
closed) and passes them.

### 2.3 The one upload with no auth check

`uploadGuarantorPhoto` was the only upload in the class that did not look at
`FirebaseAuth.currentUser` before writing. Its siblings all did. The rules still refused a write to
another user's prefix, so there was no disclosure — but the caller is written to handle `null`, and
instead it got an exception from the storage layer. It now checks that a uid exists **and** that it
is the worker whose prefix is being written, exactly as `uploadProfilePhoto` does.

### 2.4 The size limit ran after the file had already been read (R14)

Both image uploads read the whole file and *then* compared its size:

```kotlin
val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
if (bytes.size > 10 * 1024 * 1024) return null
```

The comparison is correct and useless. `readBytes()` has already put the entire file in a
`ByteArray` by the time it runs, so the limit decides whether the buffer is *uploaded* and not
whether it is *allocated*. A `Uri` is answered by whatever content provider the picked file came
from — a hostile app or a user choosing a large file by mistake — so its size is not this app's to
assume. On a low-memory device an unbounded read is an `OutOfMemoryError`, which no `catch` in this
class can meaningfully handle.

The original author had already and correctly rejected the alternative: the comment said *"using
`readBytes()`, NOT `available()`"*, because `available()` returns a hint rather than a length. The
right answer is neither — read at most `limit + 1` bytes, so "too large" is detectable without
reading further. `readImageBytesAtMost` now does that for both callers, with the 10 MB ceiling in one
constant so the client and `storage.rules` cannot drift apart.

`check_upload_size_bound.mjs` pins the *order* rather than the constant: a `.size >` comparison that
appears after a `readBytes()` in the same function is the defect, whatever number it names.

## 3. What is unreachable, and is therefore unverified

- **`QualificationEvidenceSheet` has no call site.** `grep -rn "QualificationEvidenceSheet("` matches
  only its own declaration. The whole qualification-evidence flow — including the two defects in
  §2.1 and §2.2 — cannot be reached by a user of this build.
- **`uploadKycDocument` has no call site and no test of its own.** It was the last upload with no
  authentication check at all; R39 gave it the same uid binding as its siblings (and a non-blank doc
  type), which the contract test now enforces for all five. It is left in place rather than deleted:
  the KYC flow is admin-driven in this build and the function is plausibly the intended seam, but
  nothing calls it today, so its behaviour is unverified beyond that shape.
- No upload has been executed against a real bucket from this environment: there is no project
  credential and no device. Every statement above about what Storage *does* is read from
  `storage.rules`, and every statement about what the app *sends* is read from the Kotlin.

## 4. What the tests pin

`UploadEvidenceContractTest` (JVM, static): the video branch must not fabricate a path; nothing may
return a `ref.path` without a put call on that reference; the sheet must pass the certificate bytes;
and every upload must check an authenticated uid, with the guarantor one binding it to the worker.
Each assertion was run against the pre-fix source and confirmed to fail there.

### 2.5 Ground proof had no path of its own, and its upload could not succeed (SEC-008)

`uploadJobPostPhoto` took one implicit destination, `jobs/{jobId}/initial_photos/`. Ground proof —
the before/after photographs a resident is shown when deciding whether to release escrow — had
nowhere to go, so the sheet did not upload anything at all: it assigned the literal string
`"img_after_repair"` to the job row and reported it to the caller as an uploaded URL. The destination
is now a parameter with a named constant per slot (`ProofPhotoPaths`), and a URL can only come from
Storage.

The ordering defect is recorded here because it is an upload-path fact rather than a rules one:
`addJobPost` uploaded **before** the job document existed, and `storage.rules` authorizes the job
folder by **reading that document** (`isJobParticipant`). Every attachment was therefore refused by
a rule evaluating correctly, and the caller dropped the null URL without a word. Uploads now run
after the mirror, in `ProofPhotoRecorder`.

The behaviour itself — that a file lands and is readable by the right people — is an emulator or
device question. `storage.rules` is checked structurally by `rules-test/storage.rules.check.mjs`
(all ten `match` blocks), not by an emulator run.
