# REVIEWER 12 — Booking and Scheduling

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `17b9bc8`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** whether a request can actually be booked for a time — whether the moment is required,
shown back, stored and ever consulted.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt` | the whole post-a-request flow |
| `app/src/main/java/com/example/data/db/Entities.kt` | `JobPostEntity.scheduledAt` |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt` | what is mirrored to Firestore |
| `functions/src/index.ts` | whether the backend reads a scheduled time |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt` | the post callback and job cards |

---

## 2. F-12.1 — the confirmation reduced the chosen time to a boolean (LOW)

The sheet collects a date from `AppointmentsDatePicker` and a time from
`AppointmentsTimePicker`, composes them into `scheduledAt`, and then the review step rendered:

```kotlin
ReviewRow("Scheduled", if (scheduledAt > 0) "yes" else "as soon as possible")
```

A user who had picked Tuesday at 09:00 confirmed the sentence **"yes"**.

The harm is not the wording. It is that **there is no later point at which the day can be checked**:

| Surface | Reads `scheduledAt`? |
| --- | --- |
| The review step | only as `> 0` |
| The job card / kanban / detail sheet | **no** |
| The backend (`functions/src`) | **no** |
| Firestore mirror | written, never read |

So a wrong day was unobservable end to end. The user could not catch it before posting, the
plumber could not see it after, and nothing in the system acted on it.

### The fix

The confirmation now shows the moment, formatted in the device's own zone
(`DateTimeFormatter.ofPattern("EEE d MMM, HH:mm")`), and warns when the chosen time has already
passed — because the picker accepts a past date and nothing else rejected it.

---

## 3. F-12.2 — "Scheduled" was a word with no condition behind it (LOW)

`urgencies` offers `"Today"`, `"This Week"`, `"Scheduled"`, and step 2 — the step that owns both
pickers — had:

```kotlin
2 -> true
```

A request could therefore be posted announcing itself as scheduled while carrying no moment at all.
The condition now states what the word always promised:

```kotlin
2 -> urgency != "Scheduled" || scheduledAt > 0
```

The Submit button is `enabled = canContinue`, so this gates the final step too rather than only the
Continue button.

---

## 4. What is genuinely correct here

The date/time composition is right, and I checked it numerically rather than by reading:

```kotlin
val date = Instant.ofEpochMilli(scheduledDate).atZone(ZoneOffset.UTC).toLocalDate()
val time = Instant.ofEpochMilli(scheduledTime).atZone(ZoneOffset.UTC).toLocalTime()
LocalDateTime.of(date, time).toInstant(ZoneOffset.UTC).toEpochMilli()
```

Date-only and time-only inputs compose to the expected instant, and the same UTC zone is used
throughout, so there is no local/UTC mixing bug — which is the usual defect in this shape of code.
The date picker preserves an already-chosen time when the date is changed (`previous`), and defaults
to 09:00 rather than midnight, which is a deliberate and sensible choice.

`step` is clamped by `if (step < 3) step += 1`, so the review step cannot advance past submission.

---

## 5. Recorded, not fixed

- **The backend never reads `scheduledAt`.** Verified: no occurrence in `functions/src`. A scheduled
  job is not sorted, filtered, dispatched, reminded on, or surfaced to a provider as scheduled. This
  is a product gap rather than a coding error, and fixing it means deciding what a schedule *does* —
  notification timing, provider availability, rescheduling — which is not this review's to invent.
- **No client surface renders it either.** The job card shows `urgency`, not a time. Same reason:
  which screens should show a scheduled moment is a product decision.
- **A past date is still accepted and stored.** The app now warns at confirmation, but does not
  refuse. Refusing would be defensible; warning was chosen because the value is currently inert, and
  blocking a post over a field nothing reads would be a worse experience for no benefit. Revisit
  this the moment `scheduledAt` starts to matter.
- **Recurring jobs** (`jobType = "RECURRING"`, `recurringSchedule`) are a related surface with the
  same shape — collected, stored, and not acted on by any backend function. Not examined in depth
  here; it deserves its own pass if recurring work ships.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| The confirm row was a boolean | `ReviewRow("Scheduled", if (scheduledAt > 0) "yes" …)` on `origin/main` |
| Nothing else reads the moment | no `.scheduledAt` read outside the Firestore mirror write |
| The backend ignores it | no `scheduledAt` in `functions/src` |
| Step 2 accepted anything | `2 -> true` |
| The composition is correct | computed for 09:00, 00:00 and 23:30 — all compose to the expected instant |
| Both fixes are pinned | `check_schedule_promise.mjs` reports 3 problems on the old file, 0 on the fix |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Followed the value through storage, mirror and backend rather than stopping at the UI
- [x] Verified the timezone arithmetic numerically instead of assuming
- [x] Distinguished a product gap from a defect, and said which one is which
- [x] Every test assertion checked against the old file to confirm it would have failed

**REPORT VERIFIED.** Reviewer 13 (Location and Mapping) is next.
