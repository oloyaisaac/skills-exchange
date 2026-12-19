# Proposal: what a crash report may contain

**Status: IMPLEMENTED BEHIND A GATE — processor named, approval still PENDING.**

Updated 2026-11-24 (REM-059). Read this status line carefully, because two different questions are
being answered:

| Question | Answer |
|---|---|
| Is the reporter in the build? | **Yes** — `libs.firebase.crashlytics`, and `CrashReporting` is the only class allowed to call it. |
| Is it collecting? | **Only when a release build reaches `MainActivity.onCreate`.** `setCollectionEnabled(!BuildConfig.DEBUG)` runs there. |
| Has a named person approved the data flow? | **No.** This is what remains, and it is not something a coding pass can supply. |
| Has it been shipped to anyone? | No — nothing in this repository has been deployed. |

The distinction matters because the guard `check_privacy_processors.mjs` exists precisely to stop a
processor entering the build before the table names it. That table now names it (`PROCESSORS.md`), and
the four documents steps 1–4 below require have been written, but **step 6's precondition — an approval
by a named person — has not happened.** Recording the technical work is not recording the decision, and
this document does not claim otherwise.

**Before the first release that includes this build, a named person must approve one of these options
and be recorded in `DECISIONS.md`.** Until then the build carries a reporter that is documented,
scrubbed, and unauthorised.

---

## Original proposal text, kept for the decision

**Status of the proposal: SUPERSEDED — the implementation status is at the top of this file.**

This document exists because release checklist item 3 is blocked on a *privacy decision*, not on
tooling. `audit/REVIEWER_30.md` §5c records the order: scrub the exception boundary (done), decide what
may be sent (this document), then add the dependency. Nothing here is in force until a named person
approves it, and no crash-reporting library is added to the build by this document.

## Why a decision is needed at all

The app has no crash reporting. Adding it is a one-line dependency change, and that is the problem: the
first thing a reporter does is upload the message of every uncaught exception, whether or not anyone
decided it should.

The exception boundary is now scrubbed — `CrashSafeReporting.message(e)` masks digit runs, grouped and
consecutive (`scripts/check_crash_reporting_scrub.mjs`; 45 call sites, 0 unscrubbed). But that is a
**floor**, and the floor has a measurable shape:

| What `scrubIdentifiers` masks | What it does not |
| --- | --- |
| Runs of 5+ consecutive digits (`CM31019880042E`) | Names ("Mrs Nabirye") |
| Grouped runs (`+256 772 198 420`, `256-772-198-420`) | Street, village or landmark text |
| — | Free-text chat or job descriptions quoted in an exception |
| — | Email addresses |
| — | A number spelled out in words |

So "we scrub exception messages" is true and insufficient. This document decides what may be sent at
all, which is a different question from what happens to be scrubbed.

## Option A — no crash reporting (current state)

**What is sent:** nothing.

**Cost:** crashes in the field are invisible. The first report of a fatal defect is a user complaint, or
Google Play's Android vitals after the fact — and Play Console's crash data is not under this
repository's control, which is itself worth knowing.

**Assessment:** this is a real, defensible choice for a pre-release build. It is not defensible for a
build that moves money.

## Option B — crash reporting with a redacting boundary (recommended)

**What is sent:** an exception *type*, a stack trace with file and line numbers, a fixed set of
non-identifying breadcrumbs (screen name, app version, device model, OS version), and a scrubbed
message.

**What is never sent:** user identifiers, phone numbers, NINs, free-text the user typed, chat content,
job descriptions, dispute text, audio, or any storage path containing a UID.

**How "never" is made true rather than hoped for:**

1. Messages go through `CrashSafeReporting.message(e)`, already enforced.
2. A new check refuses `log()`, `setCustomKey()` or `recordException()` given a variable whose name
   marks it as personal data (`message`, `phoneNumber`, `nationalIdNumber`, `chatText`, …). This
   extends the existing `check_no_pii_logs.mjs` field list to the reporter's own API.
3. The reporter's collection switch is set to **off by default** and turned on only in release builds,
   so a debug build — and every local test — cannot send anything.

**Still not covered by any of that, and stated rather than implied:** a stack trace contains file paths
and line numbers, and a line number points at source a developer can read. That is how crashes get
fixed; it is also a small disclosure about internal structure to whoever holds the symbol file. It
reveals nothing about a user.

## Option C — self-hosted or Play-only diagnostics

**What is sent:** Google Play's own crash and ANR data, which needs no dependency and no new processor
in the app, but arrives hours late and is bounded by Play's console.

**Assessment:** worth doing regardless of A or B, because it costs nothing and covers the ANR gap. It
does **not** satisfy checklist item 3 as written, which asks for a deliberate crash to appear in a
console this team controls.

## Recommendation

**B, plus C as a backstop.** The reason is the shape of the scrubber: message-level masking cannot see a
name, and a crash report is the one channel where an arbitrary string leaves the device unread by a
human. Sending a type, a stack and fixed breadcrumbs keeps the diagnostic value — which is
"which line threw" — while removing the part that varies per user.

## What approving this commits to

If approved, these changes follow, in this order:

1. `docs/privacy/PROCESSORS.md` — add the reporter as a processor, with purpose, data categories and
   transfer basis. Its own rule 1 says a processor must be named before it is enabled, and today it
   would be silent about this one.
2. `docs/privacy/ROPA.md` — a new inventory row: crash and diagnostic data, subject, purpose, basis,
   location, recipients, retention.
3. `docs/privacy/RETENTION.md` — a retention window for crash reports. Suggested 90 days, matching
   notifications; Crashlytics defaults differ and the shorter of the two should win.
4. `docs/privacy/DSAR.md` — an access/deletion answer, since a crash report keyed to a device is
   personal data and a deletion request must reach it.
5. Confirm the app's in-product privacy notice links to these and describes crash reporting in one
   sentence a user can understand.
6. Only then the dependency, per `audit/REVIEWER_30.md` §5c step 3.

Steps 1–4 are documentation and could be drafted on approval. Step 5 needs the copy owner. Step 6 needs
the build to be verified in CI, which it can be.

## Who has to approve

Not an engineering decision alone. `docs/privacy/ROPA.md` states that Uganda's Data Protection and
Privacy Act 2019 is the primary regime, and crash diagnostics are processing like any other. The
approver should be whoever owns the privacy notice, and the approval should be recorded in
`DECISIONS.md` with a date so the next person knows who decided and when — which is the same standard
`DECISIONS.md` already holds for product calls.

## What this document deliberately does not do

- It does not enable anything.
- It does not claim any processor agreement exists. `PROCESSORS.md` is explicit that contract status is
  recorded per row and several rows say "required before production"; this one would say the same.
- It does not assert the current build sends nothing in every case. Play Console's vitals exist
  independently of this repository, and that is stated in Option C rather than glossed over.
