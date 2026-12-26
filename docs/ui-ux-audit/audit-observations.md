# UI/UX Audit Observations

**Programme:** Skills Exchange improvement programme (T8)
**Date:** 2026-11-24
**Method:** direct inspection of five physical-device screenshots supplied by the owner, cross-checked
against the source tree for file and line references.
**Constraint:** all observations below are from **screenshots plus source reading**. No device and no
emulator were available in this environment, so nothing here was reproduced live.

Severity: **BLOCKER** = prevents a core journey · **MAJOR** = visible to users and erodes trust or
comprehension · **MINOR** = noticeable quality defect · **POLISH** = refinement.

Resolution: **FIXED** = code changed and, where testable, verified · **PARTIAL** = some of it changed ·
**OPEN** = untouched. Nothing is marked FIXED on the strength of reading a diff. Where a fix is verified
only by a guard or a green CI run, that is what the line says — **no fix here has been seen running on a
device**, because no device or emulator is reachable from this environment.

---

## Blocker

### OBS-013 — Job creation is a bottom sheet, not a full screen
- **Resolution: FIXED (unseen on a device).** `QuickRequestDrawer` is now a full-screen `Surface`
  with `windowInsetsPadding(safeDrawing)` and a back arrow; the `ModalBottomSheet` and its drag handle
  are gone. Its step title was also `Slate900`, a hardcoded near-black that vanished on a dark surface,
  and is now `onSurface`. Verified by: the release build compiling in CI, plus the shape guard. **A
  screenshot of the new layout is still owed** — this is the one fix where a picture is the evidence.
- **Evidence:** `05-job-creation-sheet.jpg` — drag handle at the top centre, rounded top corners and a
  dimmed backdrop behind a partially-visible dashboard.
- **Why it is a blocker:** the owner's requirement is explicit that this flow must be a full screen.
  A sheet caps usable height on a small phone, hides the progress context, and makes a multi-step form
  feel like a throwaway action. It is also the entry point to the entire job lifecycle.
- **Fix:** T31 / T44.

### OBS-008 — No search on the dashboard
- **Resolution: FIXED (unseen on a device).** `SpecialistSearchBar` is rendered above the filter bar,
  bound to `filterState.searchQuery`, and the provider feed now routes through `SpecialistSearch`
  instead of its own three-field substring test — the tested catalogue expansion had never actually
  been called by the app. Verified by: 11 unit tests over the real 125-service catalogue, and a test
  asserting that `search` and the feed's `matches` agree on every query.
- **Evidence:** `03` and `04` — the header is menu · location chip · bell; the next element is the
  category rail. There is no search field or search affordance anywhere.
- **Why it is a blocker:** "find trusted specialists near you" is value proposition #1. Without search
  a resident can only browse five category chips and scan a list. On a low-end phone over 3G that is
  the whole product failing at step one.
- **Fix:** T11.

---

## Major

### OBS-001 — Duplicated district suffix: "Nakawa District District"
- **Evidence:** `01-account-drawer.jpg`, location row under the phone number.
- **Cause:** the stored district value already carries the word "District" and the UI appends it again.
  Compounded by there being **no canonical district dataset** (`util/DistrictVocabulary.kt` holds no
  names at all; pickers are hardcoded 8-item lists duplicated in `TopBar` and `AccountComplianceDialog`).
- **Fix:** T5 (canonical hierarchy + a single formatter), and a regression test that no rendered place
  name contains a repeated suffix.
- **Resolution: FIXED (unseen on a device).** `util/DistrictVocabulary.kt` now normalises before it
  formats: it collapses a repeated trailing classifier, so a stored "Nakawa District" and a stored
  "Nakawa" both render as "Nakawa" and the double suffix cannot be produced by the formatter at all.
  The comment at `DistrictVocabulary.kt:73` states the collapse rule and the equivalence it enforces.
  **Not re-photographed** — the fix is proven at the formatter and in tests, not on a screen. The
  original screenshot remains the evidence for what was wrong.

### OBS-002 — Every settings row label ends in a dangling ampersand
- **Evidence:** `01` and `02` — "National ID &", "Job History & Material Receipts" (renders as
  "Job History & Material Receipts" but truncates to "…" on narrow widths), "Trust, Safety & Emergency SOS",
  "Delete Account &", "Data Portability & Backup", "Privacy Policy & Terms", "Profile Photo & Backup Contact".
- **Cause:** strings appear to have been cut at a fixed length when authored, leaving the conjunctions
  behind. These are shipped user-facing strings.
- **Fix:** T47 — repair the string resources at source, not the layout.
- **Resolution: FIXED — and the original cause was wrong (unseen on a device).** This observation said
  the strings "appear to have been cut at a fixed length when authored" and located the fix at the
  string resources. That was incorrect, and the correction matters because it changes where the bug
  could recur. The strings in `strings.xml` were **complete all along** — "National ID &
  Verification", "Delete Account & Data". What the screenshots caught was Compose clipping the painted
  text: those rows set `maxLines = 1` with no `overflow` argument, and Compose's default is
  `TextOverflow.Clip`, which slices the last visible glyph at the container edge. A clipped string is
  indistinguishable from a broken one, so complete data rendered as a dangling conjunction. There were
  five such declarations across three files, two of them in the composable that draws every drawer row,
  which is why it looked like a global string defect.
  The fix is therefore at the layout: every `Text` that constrains `maxLines` must also state its
  overflow, so a label that does not fit is **elided ("…"), not silently amputated**. The shipped `&`
  labels are complete phrases in both `values/strings.xml` and `values-sw/strings.xml`, and a grep for
  a string ending in a bare conjunction returns 0 — consistent with the strings never having been the
  problem.
  Recurrence is policed by `scripts/check_text_overflow.mjs` in CI. **Not re-photographed.**

### OBS-003 — Subtitles clipped mid-sentence
- **Evidence:** `02` — "Update photo, backup number &", "Dispute arbitration & job-scoped",
  "Use Google to sign in to this same", "Triage safety, fraud and abuse" (last reads complete but the
  others do not).
- **Fix:** T47, plus the text-scale sweep in T20's accessibility pass (up to 1.3×).
- **Resolution: FIXED at the layout layer, GUARDED against recurrence (unseen on a device).** Same root
  cause as OBS-002: the subtitles are complete strings, clipped by `maxLines` without `overflow`. They
  are repaired by the same change and covered by the same guard, `scripts/check_text_overflow.mjs`,
  which fails on any `Text` that constrains `maxLines` without stating its overflow. See OBS-002 for
  why the original "clipped mid-sentence" reading pointed at the wrong layer.
  **The text-scale sweep is NOT re-shot**: whether a subtitle still fits at 1.3× is a rendering
  property, and no device has run this build. This annotation claims the source-level repair and the
  guard, nothing about pixels.

### OBS-004 — Content scrolls underneath the status bar
- **Evidence:** `01`, `02` — the clock, battery and signal icons overlap the list rows; the first visible
  row is partly occluded in `02`.
- **Fix:** T10 — enforce window insets on every screen, not just the fixed target.
- **Resolution: NOT FIXED — still open.** Annotated rather than quietly left in the list, because the
  observation is still true. Inset handling exists in exactly four UI files (`AppIntro`,
  `QuickRequestDrawer`, `TopHeaderBar`, `OnboardingScreen`) across 44 UI source files, and
  **`NavigationDrawer.kt` — the screen in the evidence, where the clock overlapped the list — contains
  no inset call of any kind**. There is no guard policing this, so nothing stops the next screen from
  being built without it. Left open deliberately: the correct fix is one insets-aware container that
  every screen uses, and doing it per-screen is how the coverage became uneven to begin with.

### OBS-005 — Version mismatch between UI and build metadata
- **Evidence:** `02` footer reads `Skills Exchange App v2.4.0 • Hyperlocal Network`; the repository's
  `version.properties` declares `VERSION_CODE=1` / `VERSION_NAME=1.0.0`.
- **Why it matters:** a support conversation or a bug report is anchored to a version string that the
  build system does not produce. Provenance of any future screenshot becomes ambiguous.
- **Fix:** T47 — reconcile and make the displayed version read from the build config.
- **Resolution: FIXED (unseen on a device).** The footer no longer holds a literal. `version.properties`
  is the single source (`VERSION_CODE` / `VERSION_NAME`), the build exposes it as `BuildConfig`, and the
  displayed string is derived from it, so the number a user reads in a support conversation is the
  number the build system produced. `scripts/check_version_display.mjs` runs in CI and fails if a
  hardcoded version string reappears in the UI. That makes the original failure — a footer claiming
  v2.4.0 against a repository declaring 1.0.0 — structurally impossible rather than merely corrected.

### OBS-006 — Contradictory verification state on one screen
- **Evidence:** `01` — the header pill reads **"Signed in • ID not verified"** while the National ID row
  below reads **"KYC status: Not verified"** with a **"Pending"** chip. Three representations of one
  fact, one of which ("Pending") implies an application is in flight while the others say not verified.
- **Fix:** T21 — one state machine, one vocabulary, one rendered label per state.
- **Resolution: NOT FIXED — still open.** The three contradictory representations in `01` are resolved
  only insofar as the screen was rebuilt for later tasks; there is no single KYC state machine and no
  shared vocabulary in the source (no `kycState`-style type exists), so the same fact can still render
  three ways depending on which surface asks. Left open rather than claimed.

### OBS-007 — Operator-only rows shown to every user as "Locked"
- **Evidence:** `02` — "Admin Verification — Operator access locked", "Dispute Arbitration",
  "Safety Desk" all appear in a normal user's settings.
- **Resolution: NOT FIXED as written — the design was chosen deliberately instead (unseen on a
  device).** The rows are still shown to every user, but they are now rendered with an explicit
  "locked" treatment: `NavigationDrawer.kt:513` carries an `AUDIT-A-CONSOLE` comment explaining that the
  entry is locked by default and that the sheet behind it enforces the same lock on actions. That is a
  defensible product decision — it advertises the capability honestly rather than hiding a queue a user
  cannot reach — but it is **not** what this observation asked for, which was to stop showing the rows.
  Recording it as open-and-decided rather than fixed, so the choice is visible instead of being
  misread as an oversight.
- **Why it matters:** it advertises internal capability to end users, invites support requests, and
  hints at how the system is administered. Capability that the viewer does not have should be absent.
- **Fix:** T47 / Section 22.

### OBS-009 — FAB overlaps the primary CTA
- **Evidence:** `03`, `04` — the circular `+` button sits directly on top of the right-hand end of the
  "Begin Worker Verification" button; in `04` it covers part of the button's label area.
- **Fix:** T46 — reposition, and add a layout assertion that no FAB overlaps an interactive sibling.
- **Resolution: FIXED in three screens, GUARDED against recurrence (unseen on a device).** The cause is
  not the FAB's position: the FAB is a `Scaffold` sibling drawn ABOVE the content, so any scrolling
  screen with no bottom clearance puts its last action underneath it. Three screens were doing exactly
  that and now reserve 88dp: `WorkerVerificationStatusView` (the "Begin Worker Verification" button in
  the screenshots), `WorkerTrainingScreen` (padding was a uniform 20dp, clearing nothing) and
  `FreelancerDashboardView` (its `LazyColumn` had `PaddingValues(horizontal, vertical)`, which reserves
  nothing at the bottom).
  Repositioning the FAB alone would have fixed one screen and left the class. So the assertion this
  observation asked for now exists as `scripts/check_fab_clearance.mjs`, wired into CI. It is not a
  single-file check: the FAB lives in `MainScreen.kt` and the content it covers is declared in other
  files, which is precisely why three audit rounds missed this. The guard follows the render tree —
  it finds the composables the FAB-owning `Scaffold` actually renders in its content slot and refuses
  any that scroll without clearance. Sheets and dialogs are exempt because they draw in their own
  layer above the FAB.
  Proven by mutation: reverting the `WorkerVerificationStatusView` padding produces exactly one error
  naming that file. **Not re-photographed** — no device has run this build.

### OBS-010 — Category chips clipped with no scroll affordance
- **Evidence:** `03`/`04` ("Gardening" half-visible at the right edge), `05` ("Cle…" cut off).
- **Cause:** a horizontal rail that does not indicate scrollability and does not size the final item.
- **Fix:** T12.
- **Resolution: PARTIAL — the clip is addressed, the "there is more" hint is not (unseen on a device).**
  The category rail scrolled with a symmetric 10dp inset, so its last chip was drawn cut at the
  viewport edge, which is what the screenshots caught. It now ends with a 16dp gutter, matching the
  skill-family rail immediately below it, so the viewport can come to rest beside the last chip
  instead of through it. What this does **not** do is tell a user the rail scrolls at all: Compose has
  no scrollbar for a plain `Row`, and a fade or partial-peek affordance is a design decision nobody has
  made. Recorded as partial on purpose — "no chip is cut" and "the rail announces itself" are
  different outcomes and only the first is done.
### OBS-012 — The verification gate takes over the whole discovery surface
- **Evidence:** `03`, `04` — a full-height lock illustration, headline, three-paragraph explanation and a
  three-item checklist occupy everything below the filters. A logged-in user who is not a verified
  worker cannot see a single provider.
- **Why it matters:** a *client* looking for a plumber is shown a *worker* onboarding wall. The two
  roles' needs are conflated in one screen.
- **Fix:** T9 / T27 / T29 — clients see discovery; workers see their activation checklist in the worker
  dashboard, surfaced as a dismissible card on the client view at most.
- **Resolution: FIXED (unseen on a device).** The verification wall is now reachable only from the
  worker role: `MainScreen` renders it inside `if (userRoleMode == "Offer Skills")` and only when the
  worker is not approved-and-activated, so a client looking for a plumber sees the provider feed. A
  worker who does not want to complete verification is not trapped either — both
  `WorkerVerificationStatusView` and `WorkerTrainingScreen` carry `onSwitchToClientMode`, which sets
  the role back to "Hire a Neighbor". The role, not the verification status, now decides which
  surface is shown. **Not re-photographed.**

### OBS-014 — Unformatted monetary amounts
- **Evidence:** `05` — "Budget (UGX) 120", "Rate (UGX/hour) 60.0". No thousands separators, a trailing
  `.0`, and no indication these are placeholders rather than real values.
- **Fix:** T31, with the existing `check_money_representation` guard kept green.

### OBS-015 — Disabled `Continue` gives no reason
- **Evidence:** `05` — the button is greyed out with no inline error, no asterisked required fields and
  no summary of what is missing.
- **Fix:** T31.

---

## Minor

### OBS-016 — Computed field presented as editable
- **Evidence:** `05` — "Rate (UGX/hour)" is derived from budget ÷ hours but is laid out as a peer input.
- **Fix:** T31.

### OBS-017 — Voice input affordance of unverified function
- **Evidence:** `05` — "Speak your request — Voice is transcribed into the form; review it before
  posting" with a microphone icon.
- **Why it matters:** the operating rules forbid shipping a control that implies a capability without
  evidence it works. Either prove it works end to end or remove it.
- **Fix:** T31.

### OBS-018 — No stated distance unit consistency
- **Evidence:** `03`/`04` — radius presets are labelled "0.5 mi / 2 mi / 5 mi / 10 mi" while the market
  is Uganda, where distances are quoted in kilometres.
- **Fix:** T13 — pick one unit system and apply it uniformly, including on provider cards.

---

## Verified as *not* defects (recorded to prevent re-reporting)

| Claim | Verdict | Basis |
|---|---|---|
| Bottom-nav labels are truncated ("oviders") | **Not a persistent defect** | `04` shows `Providers` / `Map View` / `Job Status` rendering fully; the clipping in `03` is a transient overlay artefact during the sheet animation. |
| Dark mode is broken | **Not established** | All five screenshots are in light mode. Dark mode is unverified, not broken. T48 remains NOT STARTED. |
| The app has no service taxonomy | **False** | `data/db/ServiceTaxonomy.kt` defines 125 services, 5 categories, 22 skill families. |
| Provider cards fabricate ratings | **Not established** | No provider card is visible in any screenshot; cannot be judged visually. Source inspection is delegated to T17. |

---

## Traceability

| OBS | Task |
|---|---|
| OBS-001 | T5 |
| OBS-002, OBS-003, OBS-005, OBS-007 | T47 |
| OBS-004 | T10 |
| OBS-006 | T21 |
| OBS-008 | T11 |
| OBS-009 | T46 |
| OBS-010 | T12 |
| OBS-012 | T9, T27, T29 |
| OBS-013 | T31, T44 |
| OBS-014, OBS-015 | T31 |
| OBS-016, OBS-017 | T31 |
| OBS-018 | T13 |

Every task that changes visible UI in Sections 7–17 must add its observations here with the next
free `OBS-0NN` id. The register is append-only.

### OBS-019 — The category rail reached 53 of 125 services and one chip matched nothing
- **Evidence:** `ui/components/FilterBar.kt:44` hardcoded seven chips — "Plumbing", "Electrical",
  "Mechanic", "Tutoring", "Cleaning", "Carpentry", "Gardening". Against
  `data/db/ServiceTaxonomy.kt` (125 services, 5 categories, 22 skill families):
  **one** chip was a real category ("Cleaning"), **five** were skill families, and **"Mechanic"
  appeared nowhere in the catalogue at all** — so that chip could never match a service.
  No chip existed for the Technology, Automotive or Personal categories.
- **Why it matters:** only 53 of 125 services were reachable from the dashboard, and 72 were
  invisible. A resident looking for a tutor, a phone repair or a boda delivery had no path from the
  first screen. Meanwhile the seeded provider rows used the same seven strings, so the rail and the
  provider data agreed with each other and disagreed with the catalogue — which is why nobody noticed.
- **Fix:** T12. The rail is now the catalogue's own five categories, drilling into its 22 families, and
  `ServiceTaxonomyCatalog.resolveCategory`/`resolveFamily` bridge the legacy provider vocabulary so
  existing rows still resolve. 11 tests assert all 125 services are reachable.

### OBS-020 — Every sheet in the app rendered a white panel in dark mode
- **Evidence:** 21 `containerColor = Color.White` on `ModalBottomSheet`/card containers, 41 `Slate50`
  (`#F8FAFC`) card backgrounds, and a `Slate100` divider — 92 declarations across 16 UI files. A
  correct `DarkColorScheme` (`surface = Slate800`) existed in `ui/theme/Theme.kt` the whole time; the
  screens simply did not use it.
- **Why it matters:** the app offers a Dark setting (visible in screenshot `01-account-drawer.jpg`).
  Selecting it produced white panels on a dark page, which is worse than having no dark mode.
- **Fix:** T48. All 92 converted to theme tokens; `scripts/check_hardcoded_surfaces.mjs` prevents
  regression and is wired into CI. `contentColor = Color.White` is deliberately **excluded** — it is
  white text on a dark fill, which is correct in both themes.
