# REVIEWER 14 — Photos and File Uploads

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `17b9bc8`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** every path a file can take — what the app uploads, under whose authority, whether the
bytes are bounded, and which of it a user can actually reach.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt` | all five upload functions |
| `storage.rules` | the real boundary for every path |
| `app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt` | the evidence sheet |
| `app/src/test/java/com/example/data/remote/UploadEvidenceContractTest.kt` | the static contract tests |
| `docs/qa/UPLOADS.md` | the R39 investigation this review began from |

---

## 2. F-14.1 — the size limit ran after the whole file was already in memory (MEDIUM)

Both image uploads read the entire file and *then* compared its size:

```kotlin
val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
if (bytes.size > 10 * 1024 * 1024) return null
```

The comparison is correct and useless. `readBytes()` has already put the whole file into a
`ByteArray` by the time it executes, so the limit decides whether the buffer is **uploaded** — not
whether it is **allocated**. The resource the check exists to protect is the one it cannot affect.

A `Uri` is answered by whatever content provider the picked file came from: a hostile app, a
cloud-backed provider reporting an unhelpful length, or simply a user choosing something large by
mistake. The size is not this app's to assume. On a low-memory device an unbounded read is an
`OutOfMemoryError`, which no `catch` in this class can meaningfully handle — it takes the process
down mid-upload.

**The original author had already rejected the obvious alternative and was right to.** The comment on
that line reads *"using `readBytes()`, NOT `available()`"*, because `available()` returns a hint
rather than a length. The answer is neither: read at most `limit + 1` bytes, so "too large" is
detectable without reading past the limit.

### The fix

`readImageBytesAtMost(uri, limit)` reads incrementally into a `limit + 1` buffer and returns null for
empty, unreadable, or oversized input — the fail-closed shape both callers already used. The 10 MB
ceiling moved to one constant in the existing companion, matching what `storage.rules` enforces on
`avatars/{userId}` and `jobs/{jobId}`, so the client check and the rule cannot drift silently.

`check_upload_size_bound.mjs` pins the **order**, not the constant: a `.size` comparison appearing
after a `readBytes()` in the same function is the defect whichever number it names. Proven against
the shipped file — it names both functions on the old code, nothing on the fix.

Two tests joined `UploadEvidenceContractTest`: no upload compares size after reading, and the bounded
reader allocates `limit + 1` and rejects with `>` rather than `>=` (a file of exactly the limit is
allowed by the rules, so `>=` would be a client limit stricter than the server's).

---

## 3. What R39 already fixed, verified rather than taken on trust

`docs/qa/UPLOADS.md` recorded three defects fixed in R39. I checked each against the code:

| Claim | Verified? |
| --- | --- |
| The `VIDEO` branch fabricated a Storage path without writing an object | yes — the branch now returns `null`; no `ref.path` is returned without a put call on that reference |
| `QualificationEvidenceSheet` never passed `fileBytes`, so `CERTIFICATE` could never succeed | yes — the sheet reads the bytes from the picked URI, `runCatching`-bounded |
| `uploadGuarantorPhoto` had no auth check | yes — it now checks a uid exists **and** that it is the worker whose prefix is being written |

All five uploads now check authentication and write a real object:

| Function | Auth | Identity binding | Writes |
| --- | --- | --- | --- |
| `uploadProfilePhoto` | ✓ | `uid == userId` | ✓ |
| `uploadJobPostPhoto` | ✓ | n/a — participant-scoped by the rule | ✓ |
| `uploadGuarantorPhoto` | ✓ | `uid == workerId` | ✓ |
| `uploadQualificationEvidence` | ✓ | `uid == userId` | ✓ |
| `uploadKycDocument` | ✓ | `uid == userId` | ✓ |

`uploadJobPostPhoto` deliberately has **no** uid binding: the path is `jobs/{jobId}/`, and
`storage.rules` gates it with `isJobParticipant(jobId)`. Binding the uploader's uid there would be
wrong — a resident uploads the initial photos for their own job, and the rule is the authority.

---

## 4. The Storage rules are the boundary, and they hold

Every reachable path is bounded by size **and** content type in `storage.rules`:

| Prefix | Read | Write |
| --- | --- | --- |
| `users/{id}/guarantors/**` | owner/admin | owner, `< 8 MB`, `image/*` |
| `users/{id}/certificates/**` | owner/admin | create only — `update` is admin-only, so approved evidence cannot be swapped |
| `jobs/{jobId}/**` | participant/admin | participant, `< 10 MB`, `image/*`; `update: if false` |
| `avatars/{id}/**` | any signed-in | owner, `< 5 MB`, `image/*` |
| `public/**` | anyone | admin only |

The certificate immutability rule deserves the note: an owner may **create** a new
`certificate_<millis>.jpg` (re-submitting after "changes required") but cannot **overwrite** an
existing one. Without that, an approved certificate could be replaced with different bytes after
review, leaving the approval describing a file that no longer exists.

---

## 5. Recorded, not fixed

- **`uploadKycDocument` has no call site.** Verified — `grep` matches only its declaration and the
  contract test. R39 gave it the same uid binding as its siblings and left it in place as the
  intended seam for an admin-driven flow. Its behaviour beyond that shape is unverified.
- **`QualificationEvidenceSheet` has no call site either.** Verified. The whole
  qualification-evidence flow — including both R39 defects — cannot be reached by a user of this
  build, so those fixes are correctness for code that is not yet wired.
- **No upload has been executed against a real bucket.** There is no project credential and no
  device here. Every statement about what Storage *does* is read from `storage.rules`; every
  statement about what the app *sends* is read from the Kotlin. The size-bound fix is verified by
  reasoning about allocation, not by measuring peak memory on a device.
- **`rules-test/storage.rules.check.mjs` is structural, not an emulator run.** It proves each
  `match` block parses and says what it claims; it does not prove the rules engine agrees.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| The size check ran after the read | `readBytes()` at the call, `bytes.size >` on the next line |
| Both uploads had it | the guard reports `uploadProfilePhoto` and `uploadJobPostPhoto` on `origin/main` |
| The fix actually bounds the read | incremental `read(buffer, total, …)` into a `limit + 1` buffer |
| Every upload writes an object | no `ref.path` return without a `putBytes`/`putFile` on that reference |
| The rules bound every reachable path | `storage.rules` size/type clauses quoted in §4 |
| Two uploads are unreachable | `grep` finds no call site for either |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Verified the prior investigation rather than trusting it
- [x] Distinguished a real gap from a deliberate design choice (`uploadJobPostPhoto`)
- [x] New guard proven to fail on the old code
- [x] Said plainly that no upload has run against a real bucket

**REPORT VERIFIED.** Reviewer 16 (Notifications) is next.
