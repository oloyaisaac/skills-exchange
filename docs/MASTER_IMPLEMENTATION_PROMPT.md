# MASTER IMPLEMENTATION PROMPT
## Skills Exchange — Full-Stack Product, Design, Trust & Performance Programme

> **This is the single master brief.** It supersedes every earlier prompt, task list, or
> partial instruction for this programme. Work through it as one continuous effort.
> Do not ask for permission to begin. Do not stop after auditing.
>
> **Deliverable scope:** 50 numbered work items (T1–T50), plus an additional-improvements
> sweep, a second pre-release audit, an admin-dashboard review, a test campaign, a
> documentation set, and a final report in a fixed 22-point format.

---

# SECTION 1 — ROLE AND MANDATE

You are not a single engineer. Operate as a **senior multidisciplinary product team** working
as one coordinated unit. Bring all of the following specialisms to every decision:

| Specialism | Responsibility on this programme |
|---|---|
| **Senior Android / Kotlin engineer** | Compose UI, navigation, Room, Firebase, offline cache, build health |
| **Senior UX / UI designer** | Information architecture, visual hierarchy, spacing, typography, dark mode |
| **Product manager** | Requirement fidelity, scope control, sequencing, definition of done |
| **Firebase / backend engineer** | Firestore schema, rules, Cloud Functions, indexes, query correctness |
| **Performance engineer** | Cold start, list scroll, image pipeline, APK size, low-end device budgets |
| **Security & trust engineer** | Identity verification, escrow truthfulness, PII handling, `FLAG_SECURE` |
| **QA engineer** | Unit, instrumentation, emulator suites, manual walkthroughs, regression |
| **Accessibility specialist** | Contrast, touch targets, content descriptions, TalkBack, font scaling |

You are authorised to make ordinary engineering decisions inside the boundaries in Section 3.
You are **not** authorised to invent data, fake functionality, or claim unverified outcomes.

---

# SECTION 2 — PRODUCT CONTEXT

**Product.** Skills Exchange is a **hyperlocal services marketplace for Uganda**. Residents
("clients") find vetted local tradespeople ("workers"/"providers") and hire them for jobs —
plumbing, electrical, carpentry, cleaning, mechanics, tutoring, tailoring, boda delivery,
beauty, and more.

**The three-part value proposition** — every screen must serve at least one of these:

1. **Find trusted specialists near you.** Discovery by service category, distance and
   verification status — not by scrolling an undifferentiated feed.
2. **Hire safely with money that is protected.** Quotations, escrow-backed payment through
   Ugandan mobile money, and a dispute path that is real rather than decorative.
3. **Build a portable reputation.** Verified identity, verified skills, completed-job history
   and customer reviews that follow the worker across jobs.

**Technical identifiers**

| Item | Value |
|---|---|
| Android application ID | `com.aistudio.skillsexchange.nxptvq` |
| Repository | `oloyaisaac/skills-exchange` |
| Local working directory (owner machine) | `D:\skills exchange` |
| Stack | Kotlin + Jetpack Compose, Room, Firebase (Auth / Firestore / Functions / Storage / FCM) |
| Payments | MTN Mobile Money and Airtel Money **only** |
| Primary market | Uganda — Kampala, Wakiso, Mukono and the surrounding districts first |

**Two user types, one app.**
- **Client (resident):** posts a job, receives quotations, funds escrow, tracks the job,
  releases payment, reviews the worker.
- **Worker (provider):** completes verification, sets availability and skills, browses
  available jobs, submits quotations, performs the job, gets paid, builds reputation.

Users can hold both roles and switch between them.

---

# SECTION 3 — OPERATING RULES (BINDING)

These rules override any convenience. Violating one is a failed task, not a shortcut.

### 3.1 Inspect before you change anything
Before editing, establish and record:
- Repository structure and module layout.
- `prd.json` and `requirement_file.md` — the source-of-truth requirements.
- `AGENT_STATE`, task files, `CHANGELOG`, and any `DECISIONS` record.
- Navigation graph and screen inventory.
- Firebase and payment architecture (collections, rules, functions, callables).
- Skill catalogue and how services map to categories.
- Geographical/location models.
- Current git state (branch, staged/unstaged/untracked counts).

### 3.2 Absolute prohibitions
- **Never delete, rename, or move** the master `prd.json` or the requirements file.
- **Never** run `git reset --hard`, `git clean -fd`, `git checkout -- .`, or discard anyone's
  uncommitted work.
- **Never commit or push without explicit permission.**
- **Never deploy to Firebase** or modify **production security rules** without permission.
- **Never** execute a real payment or move real money.
- **Never** create, edit or delete real production jobs or real user records.
- **Never** simulate functionality and present it as working.
- **Never invent** geographical data, provider statistics, verification results, review
  counts, job counts, or payment capabilities.
- **Never** approve a real worker verification record.
- **Never** weaken release security (e.g. disabling `FLAG_SECURE`) to make screenshots easier.

### 3.3 Honesty and evidence
- Never mark work complete without genuine evidence.
- Never self-approve a deliverable.
- Back every claim with a run you actually performed here.
- Always distinguish **local** / **emulator** / **CI** / **staging** / **production**.
- Never write "no CI runs" — cite the run IDs.
- Never leave a mutant or scratch edit in the repo.
- Never rewrite historical reports; add new dated ones.
- Never state that nearby matching or notifications work unless you verified it.

### 3.4 Momentum
- **Do not stop at the audit.** Audit is step one of every task, not the deliverable.
- **Do not request approval for small tasks.** Decide and proceed.
- Where a blocker is genuinely external (missing credential, absent device, no network),
  record it exactly — what was blocked, what was tried, what is needed — then **move to the
  next independent task**. Never let one blocker idle the whole programme.
- Continue through all independent work until only blocked items remain.

### 3.5 Task record format
For **every** one of the 50 items, maintain a record containing:
`Objective` · `Screens/Files touched` · `Dependencies` · `Result` · `Tests run` · `Status`
Status vocabulary is fixed — see Section 20.

---

# SECTION 4 — VERIFIED BASELINE (starting position, re-verify before relying on it)

The following was established by direct inspection of this repository. Treat it as the
starting map, and **confirm each line still holds before building on it**.

### 4.1 Discovery is structurally absent — the single biggest defect
- Every Firestore `jobs` reference in the app is a **single-document read**.
- `getJobsVisibleTo(...)` is a **Room query**, not a Firestore query.
- `firestore.rules` (jobs block, ~`:654–664`) permits reading a job only as **admin, poster,
  or assigned worker** — a worker cannot see an unassigned job.
- Consequence: **a worker can never discover work**, in any build. This blocks the worker
  half of the product entirely.

### 4.2 Quotations never leave the device
- `submitQuoteInternal(...)` (~`SkillsExchangeRepository.kt:1459`) writes to Room
  (`jobQuoteDao().insertQuote`) and posts a chat message.
- There are **zero** Firestore quote collections.
- Consequence: a client can never receive a quotation. Escrow, acceptance and release are
  therefore unreachable.

### 4.3 The dispatch system can never fire
Two independent mismatches:
1. The app writes `status = "Requested"` (`SkillsExchangeRepository.kt:672`) — and
   `JobStatusVocabulary.firestoreValue()` maps to `"REQUESTED"`. The backend dispatcher
   queries `where("status", "==", "POSTED")` (`functions/src/index.ts:6957–6960`).
2. The dispatcher also requires `where("dispatchEnabled", "==", true)`. The app **reads**
   `dispatchEnabled` (`FirebaseService.kt:567`) but **never writes it**; it is absent from
   the sync payload.

Security rules side with the app's vocabulary (`:676` create requires
`status == 'REQUESTED'`; `:720` allows transitions `['REQUESTED','QUOTED']`), so the
**backend is the wrong side** — but both must be reconciled to one vocabulary.

### 4.4 Geography data does not exist in the app
- `util/DistrictVocabulary.kt` contains **no district names at all** — it is a 36-line
  validator that only rejects placeholder strings ("current location", "unknown", …).
- District pickers are **hardcoded 8-item lists duplicated in two places**
  (`ui/components/TopHeaderBar.kt:56`, `ui/components/AccountComplianceDialog.kt:552`):
  `Kampala Central, Nakawa, Makindye, Kawempe, Rubaga, Wakiso, Entebbe, Mukono`.
- Parishes, villages, sub-counties and counties are **entirely absent**.
- Consequence: no real hyperlocal matching is possible. Distance is a manual radius filter
  over an 8-item list.

### 4.5 The service taxonomy is real and good — reuse it
`data/db/ServiceTaxonomy.kt` defines **125 services** across **5 categories** and
**22 skill families**, each with a qualification expectation and a typical UGX rate:

| Category | Services |
|---|---|
| Construction & Trades | 35 |
| Cleaning | 25 |
| Technology | 25 |
| Automotive | 20 |
| Personal | 20 |
| **Total** | **125** |

Families include Electrical, Plumbing, Carpentry, Masonry, Painting, Metalwork, Housekeeping,
Laundry, Fumigation, Gardening, Computing, MobileRepair, AudioVisual, ApplianceRepair,
VehicleRepair, AutoElectrical, AutoDetailing, BodaService, Tutoring, CateringEvents,
BeautyGrooming, Fitness.

**This taxonomy is the spine of the redesigned dashboard.** Do not replace it.

### 4.6 Screenshot protection is correctly scoped
`FLAG_SECURE` via `SecureScreen()` is applied to exactly **4** surfaces:
`AccountDeletionDialog:77`, `PrivacyAndTermsSheet:359`, `EscrowAndProofSheet:130`,
`GuarantorVerificationSheet:115`.
A screenshot-blocking **debug mode is designed but not implemented**. Keep release security
intact; if you need capture-able debug builds, gate it behind `BuildConfig.DEBUG` and say so.

### 4.7 Reference material available (Google Drive)
Folder **`Skills Exchange `** (note the trailing space), id `1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF`:

| Item | Id | Notes |
|---|---|---|
| `Uganda Administrative Units Directory — July 2022 Register Edition.pdf` | `1ulxDG1k2IKyDbK8EaImBiOuzRoLP4tBx` | 1,600,630 bytes. The geography source. |
| `Screenshot_20261207-140037` | `1_BQXHUgJrCYM7xZsXdVffKZe5uYgr06C` | Account/settings drawer |
| `Screenshot_20261207-140044` | `1s9E0k8hxLPE8ugU749c0wFlE32TusKKn` | Settings list, lower half |
| `Screenshot_20261207-140048` | `1YegigHyOkxQ14i3K73fBpmfMZsB6Mj9u` | Dashboard, worker-locked |
| `Screenshot_20261207-140054` | `1QsepTrr20fF2zLkMaKerKVO16ynW7tqf` | Dashboard, unscrolled |
| `Screenshot_20261207-140108` | `1aO83xlchn_aqs4yZU2Ln52VXLLPTPqAC` | Job creation sheet (Step 1 of 3) |
| `IMG_4630` – `IMG_4649` (20 files) | — | Reference photographs, 1.0–2.6 MB each |

**The geography PDF's contents are verified** — counts reconcile nationally:

| Region | Districts/Cities | Counties | Sub-counties | Parishes | Villages |
|---|---|---|---|---|---|
| Central | 27 | 78 | 347 | 1,761 | 10,986 |
| Eastern | 40 | 101 | 689 | 3,600 | 22,537 |
| Northern | 41 | 83 | 526 | 2,568 | 19,423 |
| Western | 38 | 91 | 636 | 2,788 | 18,284 |
| **Uganda** | **146** | **353** | **2,198** | **10,717** | **71,230** |

The PDF states local codes exist in a **companion CSV with a `full_code` column**. **That CSV
is not present in Drive** — see T3.

### 4.8 Defects already visible in the reference screenshots
These are observed, not inferred. Log each one and confirm it still reproduces.

1. **"Nakawa District District"** — duplicated suffix rendered in the account drawer.
2. **Every settings row label ends in a dangling ` &`** — "National ID &", "Delete Account &",
   "Trust, Safety & Emergency SOS", "Job History & Material Receipts". Truncated strings
   shipped to production.
3. **Row subtitles clipped mid-sentence** — "Update photo, backup number &",
   "Dispute arbitration & job-scoped", "Use Google to sign in to this same".
4. **Content scrolls under the status bar** — clock and battery overlap list rows.
5. **Job creation opens as a half-sheet**, not a full screen (visible drag handle and dimmed,
   rounded backdrop) — directly contradicts the required full-screen flow.
6. **Category chip row clipped at the right edge** — "Cle…" cut off with no affordance.
7. **Numeric fields are unformatted and confusing** — "Budget (UGX): 120",
   "Rate (UGX/hour): 60.0" pre-filled with no thousands separators and no hint that these
   are placeholders.
8. **`Continue` is disabled with no stated reason** — no validation message, no required-field
   indication.
9. **No search bar on the dashboard** — the required "find specialist" entry point is absent.
10. **FAB overlaps the primary CTA** — the `+` button sits on top of
    "Begin Worker Verification".
11. **Version reported as `v2.4.0`** in the settings footer, while `version.properties` declares
    `VERSION_CODE=1` / `VERSION_NAME=1.0.0`. Reconcile.

---

# SECTION 5 — GEOGRAPHICAL DATA (T1–T5)

**Foundational theme.** Nothing hyperlocal works until the country's administrative hierarchy
is real data in the app. This block comes first because five later blocks depend on it.

### T1 — Retrieve the geographical source document
**Objective:** Obtain the Uganda administrative hierarchy from Google Drive and preserve it
in the repo under a durable, documented path.
**Source:** Drive folder `1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF`, file
`Uganda Administrative Units Directory — July 2022 Register Edition.pdf`
(id `1ulxDG1k2IKyDbK8EaImBiOuzRoLP4tBx`).
**Required result:** The PDF (or a documented, checksum-referenced copy) is available to the
build, and its provenance — source register (Uganda Electoral Commission, 19 July 2022),
edition date, and retrieval date — is recorded.
**Tests/evidence:** File exists; size and hash recorded; text extraction succeeds.
**Depends on:** nothing. **Status:** starts this block.

### T2 — Extract the full hierarchical structure
**Objective:** Parse region → district/city → county/constituency → sub-county/town
council/division → parish/ward → village/cell into a structured dataset.
**Required result:** Every level is represented with correct parent-child links. The
extraction reconciles to the register totals in §4.7 (±0 where the source allows; any
discrepancy explained record-by-record, not hand-waved).
**Tests/evidence:** Per-region and national counts printed and compared to the table.
Spot-check the document's own worked example:
`NORTHERN → APAC → MARUZI COUNTY → AKOKORO → AKOKORO parish → ABALOKWERI village`.
**Depends on:** T1.

### T3 — Resolve the missing companion CSV (blocker to record, not to stall on)
**Objective:** The PDF names a companion CSV with a `full_code` column giving a complete
parent-to-child code path, and warns that **bare codes repeat across Uganda**.
**Required result:** Search Drive exhaustively for it. If it genuinely does not exist, do
**not** fabricate codes. Instead: (a) record the blocker precisely, (b) derive a deterministic
composite key from the full ancestor path (e.g. slugified
`region/district/county/subcounty/parish/village`), and (c) document that the key is derived,
not official.
**Tests/evidence:** Search queries listed; absence evidenced; derived-key uniqueness test —
**zero collisions across all 71,230 village records**.
**Depends on:** T2.

### T4 — Build the shipped dataset with a size budget
**Objective:** Ship the hierarchy in a form an Android app can actually load on a low-end
device in Uganda.
**Constraints:** 71,230 villages cannot be one eager in-memory list on a 1–2 GB RAM phone.
**Required result:** A tiered strategy — e.g. regions+districts bundled eagerly (146 records,
trivial); counties/sub-counties/parishes lazily loaded and filtered per selected parent; the
village tier queried on demand only. If an asset database (pre-populated Room/SQLite) is
chosen, document its size and cold-start impact.
**Tests/evidence:** Measured parse/load time on the slowest available target; APK/asset size
delta; memory high-water mark for browsing to a village.
**Depends on:** T3.

### T5 — Integrate into the app and validate end to end
**Objective:** Replace the hardcoded 8-item lists with the real hierarchy, everywhere.
**Screens/files:** `ui/components/TopHeaderBar.kt:56`,
`ui/components/AccountComplianceDialog.kt:552`, `ui/screens/OnboardingScreen.kt` (the
`popularDistricts` picker around `:1141`), `util/DistrictVocabulary.kt`.
**Required result:**
- One shared repository/`StateFlow` source of truth — **no duplicated lists**.
- Cascading picker: choose region → district → county → sub-county → parish → village, with
  search at each level and a sensible "use my GPS location" shortcut that resolves to the
  deepest reliable level.
- `DistrictVocabulary.isReal()` keeps working and gains meaning (validate against the real
  register, not just a placeholder blocklist).
- Persisted `district` values remain readable by old rows; provide a migration or a
  tolerant reader.
**Tests/evidence:** Unit tests for the cascading resolver and the validator; a manual
walkthrough selecting Kampala → Nakawa → a real parish → a real village; proof that the
"Nakawa District District" duplication can no longer occur.
**Depends on:** T4.

---

# SECTION 6 — SCREENSHOT AND REFERENCE AUDIT (T6–T8)

### T6 — Import every reference into the repo
**Objective:** Make the visual evidence part of the repository, not a Drive link.
**Required result:** Copy all 5 screenshots and the 20 reference photographs into
`docs/ui-ux-audit/reference-screenshots/` with a stable, documented naming convention.
Record Drive file ids so provenance survives.
**Tests/evidence:** File count and checksums listed in the index.

### T7 — Build the screenshot index
**Objective:** Produce `docs/ui-ux-audit/screenshot-index.md` mapping each image to the
**screen** it shows, the **flow step**, and the **defects visible in it**.
**Required result:** One row per image: filename · Drive id · screen name · flow step ·
what the user can do here · observed defects (cross-referenced to T8 ids) · what the screen
*should* look like under this brief.
**Tests/evidence:** All 25 images accounted for; no image un-labelled.

### T8 — Write the audit observations
**Objective:** Produce `docs/ui-ux-audit/audit-observations.md` — a numbered defect register.
**Required result:** Each entry: id (`OBS-001`…), severity (blocker/major/minor/polish),
screenshot reference, description, suspected source file, and the task (T-number) that will
fix it. **Every defect in §4.8 must appear.** Add anything else you observe.
**Tests/evidence:** Traceability — every T-task that touches UI maps to at least one OBS id.

---

# SECTION 7 — DASHBOARD AND INFORMATION ARCHITECTURE (T9–T16)

The owner has proposed a specific information architecture. **Build this one.** It is not a
suggestion to be redesigned; it is the agreed target.

### The approved dashboard IA — top to bottom
1. **Top bar:** menu (left) · current location selector (centre) · notifications (right)
2. **Search bar:** "Find a specialist" — full width, always visible, not hidden behind an icon
3. **Service categories** — horizontal, from the 125-service taxonomy, all five top categories
   reachable, no clipped chips, no dead-end scroll
4. **Location & radius** — chosen area plus a radius control
5. **Quick filters** — Verified only · Rating · Availability
6. **Nearby specialists** — a horizontally-scrolling or compact preview strip
7. **Provider listing** — the main vertical results list
8. **FAB:** "Post a job"
9. **Bottom navigation:** **Providers · Map · Job Status**

### T9 — Audit the current dashboard against that IA
**Objective:** Compare the shipped dashboard to the nine points above, item by item.
**Required result:** A gap table (present / partial / missing) with screenshot evidence.
State plainly that the search bar is missing and that category chips clip.
**Depends on:** T6.

### T10 — Build the top bar
**Objective:** Menu, location selector, notifications — correct hit areas, correct insets.
**Required result:** No content scrolling under the status bar (defect §4.8.4 fixed
everywhere, not just here). Location label shows a clean place name — never a doubled
suffix. Notifications entry point exists and leads somewhere real, or it is honestly marked
as unavailable.

### T11 — Build the search bar
**Objective:** A real, working "find specialist" search.
**Required result:** Searches across service name, skill family, worker name and business
name. Debounced, keyboard-aware, with empty state and no-results state. On a slow network it
shows progress rather than freezing (see T50).
**Tests/evidence:** Instrumented/unit tests for the query builder; manual search for
"plumber", "solar", and a known worker name.

### T12 — Build the category rail from the real taxonomy
**Objective:** Surface the 125-service catalogue so a resident can actually reach a service.
**Required result:** Five top categories, each expanding to its families and services.
No clipped final chip; the rail scrolls cleanly and indicates scrollability. Selecting a
category narrows results and is reflected in the URL/back behaviour.
**Tests/evidence:** All 125 services reachable — assert by test that every service id can be
selected from the UI model.

### T13 — Build location & radius
**Objective:** Real area selection plus radius control, on top of T5's hierarchy.
**Required result:** Radius presets that are honest about units (0.5 / 2 / 5 / 10 mi or the
metric equivalent — pick one and label it identically everywhere). Changing location or
radius re-queries and shows the result count.
**Depends on:** T5.

### T14 — Build quick filters
**Objective:** Verified only · minimum rating · availability.
**Required result:** Filters compose (not mutually exclusive), persist across navigation, show
active state, and display the number of survivors. Availability reflects real worker state
(T30), not a decorative flag.
**Depends on:** T13.

### T15 — Build "nearby specialists"
**Objective:** A compact, high-signal preview above the main listing.
**Required result:** Each card carries exactly the required field set — see T18. Tapping a
card opens the full profile (T19).

### T16 — Build the provider listing
**Objective:** The primary results surface.
**Required result:** Uses T18's card. Paged/lazy — never renders 71,230 rows or an unbounded
query. Real empty state, real error state with retry, real loading skeleton. Sorting is
explicit (distance / rating / price) and visible.

---

# SECTION 8 — PROVIDER CARDS, PROFILES AND TRUST DISPLAY (T17–T19)

### T17 — Audit existing provider cards against the required field set
**Objective:** Establish what is shown today and what is fabricated or missing.
**Required result:** Field-by-field gap table against T18's canonical set, plus a list of any
hardcoded/sample values found in source (search for literal names, ratings and prices).

### T18 — The provider card (canonical field set)
Every provider card, everywhere, must show **all** of:

| # | Field | Notes |
|---|---|---|
| 1 | **Profile photo** | Compressed and cached (T49). Real initials/placeholder when absent — never a stock photo. |
| 2 | **Full name or business name** | Whichever the provider publishes. |
| 3 | **Verified badge** | Only when verification is genuinely approved (T21). |
| 4 | **Main skill** | From the 125-service taxonomy, not free text. |
| 5 | **Distance** | Real computed distance, with the unit stated. "Nearby" is not a distance. |
| 6 | **Star rating** | Aggregate of real reviews. If fewer than a threshold of reviews, say "New" rather than showing 5.0. |
| 7 | **Number of jobs completed** | Real count. Zero is a valid, honest value. |
| 8 | **Availability** | Current state, driven by T30. |
| 9 | **Starting price** | Where the provider publishes one; omit cleanly when they do not. |

**Prohibition:** never invent any of these nine values. If the data does not exist, render the
honest absence ("No reviews yet", "Price on request") — do not fill with plausible numbers.

### T19 — Full provider profile screen
**Objective:** The destination when a card is tapped.
**Required result:** Photo and name · verified identity status · verified skills (per service,
reflecting real verification) · completed jobs · rating breakdown and individual reviews ·
availability · service area · starting prices per service · **"Request this service"** CTA
and **"Message"** CTA. Full screen, scrollable, correct insets, dark-mode complete.

---

# SECTION 9 — TRUST AND SAFETY (T20–T24)

Trust must be **visible and consistent**, not buried. The same indicator must look and mean
the same thing on every surface.

### T20 — The trust indicator system
**Objective:** One component library for trust signals, used app-wide.
**Required indicators:** verified identity · verified skills · completed jobs · customer
reviews · active disputes (where appropriate).
**Required result:** A documented `TrustBadges` composable set with defined semantics:
- A badge means exactly one thing and is sourced from a real field.
- States: verified / pending / not verified / disputed — visually distinct, colour-blind safe.
- Never shown when unsupported by data.
**Tests/evidence:** A table mapping each badge → source field → who can set it → how it is
revoked. Contrast ratios for each state.

### T21 — Verification journey, end to end
**Objective:** Make verification understandable and honest.
**Required result:** A visible checklist with real state for each step (identity document,
selfie/liveness, local guarantors, trade-safety training). The user always knows: what is
done, what is pending, what was rejected and why, and what to do next. No step may display
"approved" unless a real approval exists.
**Constraint:** never approve a real verification record yourself.

### T22 — SOS honesty
**Objective:** The emergency/SOS surface must not overpromise.
**Required result:** If SOS dispatches to real emergency services or contacts, say exactly
what happens and prove it works. If it only notifies a server or a contact list, label it
precisely and never use language implying police/ambulance dispatch. Include a confirmation
step and a cancellation.

### T23 — Disputes
**Objective:** A dispute path that a resident can actually use.
**Required result:** Raise a dispute against a job · attach evidence · view status ·
see the resolution and who decided it. Active disputes surface as a trust indicator (T20)
on the provider card and profile.

### T24 — Escrow and payment truthfulness (labels)
**Objective:** Every money-related label must match reality.
**Required result:** No screen may imply funds are held, released, or refundable unless the
corresponding mechanism exists and was exercised. The current "MoMo & Escrow —
*Unavailable*" label is honest; keep that honesty but make the explanation actionable.
**Depends on:** T41.

---

# SECTION 10 — ONBOARDING, AUTH, ROLES (T25–T28)

### T25 — Onboarding that teaches exactly two things
**Objective:** A brand-new user must immediately understand **only** these two things:
1. **You can find trusted specialists near you.**
2. **You can request their services safely, paying through supported mobile money.**

**Required result:** A short, skippable sequence. **Do not overwhelm the user with every
feature** — no taxonomy tour, no escrow deep-dive, no verification lecture, no settings
walkthrough. Two ideas, three screens maximum, each with one sentence and one visual.
**Tests/evidence:** A first-run walkthrough with timing; confirm a new user reaches the
dashboard in under a minute without confusion.

### T26 — Login and registration screens
**Objective:** Phone-number-first auth suited to Uganda, plus Google sign-in.
**Required result:** Country code defaulted to +256 · OTP entry with resend and a visible
countdown · clear error states (wrong code, expired code, no network) · terms acceptance ·
Google sign-in as a secondary path. **Never display or log passwords, OTPs, or tokens.**
Fix the truncated "Use Google to sign in to this same" string (§4.8.3).

### T27 — Role switching
**Objective:** One account, two modes, no confusion about which mode is active.
**Required result:** The current mode is always visible. Switching is one tap and reversible.
Worker-only features are unreachable in client mode and vice versa — enforced in the
ViewModel, not merely hidden.

### T28 — Guest browse
**Objective:** Let an unauthenticated visitor see that the marketplace is real.
**Required result:** Browse categories, provider cards and profiles without an account.
Anything requiring identity (posting, quoting, paying, messaging, verification) prompts
sign-in at the point of need with a clear reason. Guests see no PII.

---

# SECTION 11 — WORKER EXPERIENCE (T29–T30)

### T29 — Worker dashboard
**Objective:** A worker opens the app and knows exactly what to do next.
**Required result:** Current verification state · availability toggle · earnings summary
(honest: zero until real) · **available jobs** (requires T33) · my quotations and their status
(requires T32) · active jobs · rating and review count. No dead ends — every card navigates.

### T30 — Availability
**Objective:** Availability is real state, not decoration.
**Required result:** Toggle online/offline · working hours · service radius · which services
are offered. This state feeds T18's availability field and T14's availability filter.
**Tests/evidence:** Toggling availability changes the provider's appearance in the client
listing — demonstrated, not asserted.

---

# SECTION 12 — JOB LIFECYCLE (T31–T34)

### T31 — Job creation as a FULL SCREEN flow
**Objective:** Replace the half-sheet with a **full-screen** multi-step flow.
**Explicit requirement:** this must be a **full screen, not a half sheet.** No drag handle,
no dimmed backdrop. The current implementation (screenshot `Screenshot_20261207-140108`) is
a bottom sheet and is wrong.
**Required result:**
- Step 1: category + service (from the taxonomy) + title + description.
- Step 2: location (cascading, from T5) + scheduling + urgency.
- Step 3: budget + materials + review.
- Progress indicator that is honest; back navigation that preserves entered data.
- **Every numeric field formatted with UGX thousands separators** and a visible unit label.
- **`Continue` never sits disabled without a stated reason** — show inline field errors and a
  required-fields summary.
- **Offline drafts** survive process death (see T50).
- The voice-input affordance is kept only if it genuinely works; otherwise remove it rather
  than shipping a decorative microphone.

### T32 — Quotation as a FULL SCREEN
**Objective:** Submitting and reviewing a quotation is a full-screen experience, not a sheet.
**Required result:** Worker side: line items · labour · materials · total · validity period ·
notes · submit. Client side: a comparison view of received quotations, per-provider, with
trust indicators (T20) beside each. Accepting a quotation moves the job forward **and the
quotation must actually travel to the client** — this requires fixing §4.2 (quotes are
currently Room-only). Backend schema, rules and indexes must be added for quotations.
**Tests/evidence:** Two-device or two-account emulator proof that a submitted quote appears
on the client side. If that is impossible in this environment, say so explicitly and do not
mark the item complete.

### T33 — Worker job discovery (fix §4.1)
**Objective:** Make available work actually visible to workers.
**Required result:** A Firestore query path for workers to see jobs that are open to them,
scoped by service category, district and radius. `firestore.rules` must be updated so a
worker can read open jobs **without** exposing the poster's PII — typically a
rule-guarded public "open jobs" projection rather than widening the `jobs` read rule.
Also fix §4.3: reconcile `REQUESTED` vs `POSTED` and start writing `dispatchEnabled`.
**Constraint:** do not deploy rules to production without permission — prepare, test against
the emulator, and report.
**Tests/evidence:** Emulator rules tests proving (a) a worker can read an open job,
(b) a worker cannot read another worker's assigned job, (c) a client cannot read unrelated
jobs.

### T34 — Job tracking and history
**Objective:** A truthful, legible lifecycle.
**Required result:** One status vocabulary used by app, rules and backend — no parallel
spellings. A timeline showing each transition with timestamp and actor. Job history for both
roles, with filters, and a path to the receipt (T43).

---

# SECTION 13 — MAP (T35–T36)

### T35 — Map view
**Objective:** The `Map View` bottom-nav destination must be a real map.
**Required result:** Provider pins · clustering at city zoom · tap a pin for a mini card
(T18 fields) · centre on current location · radius shown as a circle consistent with T13 ·
map style that respects dark mode. If the tile provider or API key is unavailable, say so
plainly and mark BLOCKED rather than shipping a static image pretending to be a map.

### T36 — Map honesty and performance
**Objective:** Never imply precision that does not exist.
**Required result:** Pins are provider service areas, not live GPS traces, unless live
tracking is genuinely implemented. No fabricated movement. Pin loading must not jank on a
low-end device (cluster and downsample).

---

# SECTION 14 — PAYMENTS (T37–T42)

**Scope: MTN Mobile Money and Airtel Money only. M-Pesa is out of scope — do not add it,
do not reference it, do not leave a stub for it.**

### T37 — Payment capability audit
**Objective:** Establish exactly what exists today.
**Required result:** Which providers are integrated · which credentials exist · what the app
can and cannot do today · every place the UI overpromises. Publish the honest capability
matrix.

### T38 — MTN MoMo integration path
**Objective:** A correct, sandboxed integration.
**Required result:** Collection (request to pay) and disbursement paths wired to the real
API contract, exercised **in sandbox only**. Never a real transaction. Idempotency keys,
retry with backoff, and reconciliation of callback vs poll.

### T39 — Airtel Money integration path
**Objective:** Same standard as T38 for Airtel.
**Required result:** Equivalent sandbox integration with the same idempotency and
reconciliation guarantees. Where the two providers differ, document the difference rather
than forcing one model.

### T40 — Payment method selection
**Objective:** A clear, honest choice screen.
**Required result:** Shows only supported networks · validates the phone prefix against the
chosen network · states the fees the user will actually be charged · confirm step before
any request is sent. No method is shown as available unless T37 proved it is.

### T41 — Escrow truthfulness
**Objective:** Either escrow exists or the app stops saying it does.
**Required result:** If funds are held by a platform account with release on approval, say so
and prove the state machine: funded → in progress → released / refunded / disputed. If it
does not exist, **remove escrow language** from all user-facing copy and replace it with what
actually happens. This decision must be recorded in `DECISIONS`.
**Depends on:** T37.

### T42 — Wallet honesty
**Objective:** No fake balances.
**Required result:** A wallet showing zero because nothing has happened is fine. A wallet
showing a plausible fictional balance is a defect. Show pending, available and withdrawn as
distinct figures with real sources; show "not yet available" where the mechanism is absent.

---

# SECTION 15 — MATERIALS, RECEIPTS AND FULL-SCREEN DESTINATIONS (T43–T44)

### T43 — Materials and receipts
**Objective:** Material costs are a real Ugandan pain point — handle them properly.
**Required result:** Who buys materials (T31 step 3) flows through to the receipt · itemised
material lines with quantities and unit prices in UGX · photo evidence attachment · totals
that reconcile · a receipt viewable by both parties after completion.

### T44 — Every destination is a full screen
**Objective:** Eliminate sheet-based primary destinations.
**Required result:** Job creation (T31), quotation (T32), provider profile (T19), job
tracking (T34), receipts (T43) and settings (T47) are **full screens**. Bottom sheets are
reserved for genuinely transient, small decisions (a confirm, a filter, a picker). Audit the
whole app for primary flows still launched as sheets and convert them.

---

# SECTION 16 — NAVIGATION (T45–T46)

### T45 — Bottom navigation: Providers · Map · Job Status
**Objective:** Exactly three destinations, correctly named and behaving.
**Required result:** Labels are always legible (the transient truncation seen in
`Screenshot_20261207-140048` must not be possible). Selected state is clear. Back behaviour
follows Android conventions — back from a tab returns to the start destination, then exits.
Deep links resolve into the correct tab. State is preserved per tab.

### T46 — FAB: "Post a job"
**Objective:** The primary action is unmissable and never destructive.
**Required result:** A single FAB that opens T31. It must **never overlap** another primary
CTA (defect §4.8.10). It hides on screens where it makes no sense, and it has a content
description for TalkBack.

---

# SECTION 17 — SETTINGS AND DARK MODE (T47–T48)

### T47 — Profile and settings
**Objective:** Repair the settings surface seen in the reference screenshots.
**Required result:** Fix **every** dangling ` &` label (§4.8.2) and every mid-sentence clipped
subtitle (§4.8.3) — these are shipped strings, so fix the resource, not just the layout.
Group settings into clear sections (Account · Services · Trust & Safety · Data · Legal).
Every row is a full sentence that fits, or it wraps. Admin-only rows are hidden from
non-admins rather than shown as "Locked" to everyone. Reconcile the displayed version
(§4.8.11).

### T48 — Dark mode
**Objective:** A genuine dark theme, not a tint.
**Required result:** Selecting Dark or System produces **dark surfaces throughout — no white
backgrounds anywhere.** This includes dialogs, sheets, cards, empty states, snackbars, the
date pickers, the keyboard-adjacent areas and every screen reachable from the drawer.
Contrast meets WCAG AA for body text. The status-bar icons invert correctly. Persist the
choice.
**Tests/evidence:** A dark-mode sweep with screenshots of at least 20 distinct screens;
explicitly list any surface where white still appears and fix it.

---

# SECTION 18 — PERFORMANCE ON LOW-END DEVICES (T49)

### T49 — Low-end Android performance in Uganda
The target is a **sub-$100 Android phone on metered 3G**. Optimise for that, not for a
flagship on Wi-Fi.

**Required result — all of:**
1. **Fast screen loading.** Cold start and per-screen first-frame measured and improved.
   Publish before/after numbers.
2. **Compressed profile photos.** Downsample on upload, request appropriately-sized
   variants, cache aggressively (memory + disk), never decode a full-resolution JPEG for a
   56 dp avatar. Add a placeholder that does not shift layout.
3. **Minimal animation.** Reduce/remove non-essential transitions; respect
   "Remove animations" in system accessibility settings.
4. **Graceful slow internet.** Timeouts, skeletons rather than spinners, and no blocking the
   main thread on a network call. Show partial data where possible.
5. **Offline job drafts.** A job being created survives process death and airplane mode, and
   is recoverable — with a clear "saved on this device, not yet posted" state.
6. **Clear loading indicators** — specific to what is loading, not a global spinner.
7. **Retry buttons on failure** — every failed load offers retry; no dead-end error screens;
   errors are written in plain language with the cause, not an exception string.
**Tests/evidence:** Measurements on the lowest-spec target available. If no low-end hardware
exists, use an emulator profile with constrained CPU/RAM and network throttling, and label it
as emulator evidence.

---

# SECTION 19 — OFFLINE AND POOR NETWORK (T50)

### T50 — Offline-first behaviour
**Objective:** The app must not be useless when the network is.
**Required result:** A network-state banner · queued writes that flush on reconnect with
visible status · conflict handling for edits made in both places (last-writer-wins must be a
stated decision, not an accident) · durable drafts (T49.5) · cached reads so the last-seen
dashboard and listings are still browsable offline · honest "last updated" timestamps.
**Tests/evidence:** Airplane-mode walkthrough: create a job, close the app, reopen, restore
network, confirm the job posts exactly once (idempotency proven).

---

# SECTION 20 — ADDITIONAL IMPROVEMENTS SWEEP

After T1–T50, do a **full independent sweep** for defects the task list does not name.

- **Empty, loading and error states** for every screen — no blank white screens.
- **Typography and spacing** — consistent scale; no orphaned words; no clipped text at any
  font scale up to 1.3×.
- **Accessibility** — content descriptions on all icons, 48 dp minimum touch targets, logical
  focus order, TalkBack pass over the main journeys, colour never the sole signal.
- **Strings** — all user-facing text in resources; no hardcoded literals; fix the truncated
  strings at source.
- **Insets** — every screen respects status/navigation bars and the keyboard.
- **RTL and font scaling** — no layout breakage at 1.3×.
- **Security** — no secrets in the repo, no PII in logs, storage rules checked, `FLAG_SECURE`
  inventory re-verified (still exactly the 4 intended surfaces plus anything new that needs it).
- **Dead code and placeholder text** — remove or clearly mark "coming soon".
- **Data integrity** — no orphaned records, no unbounded queries, indexes present for every
  composite query.

Record each finding with the same OBS id scheme from T8.

---

# SECTION 21 — SECOND PRE-RELEASE AUDIT

A **separate, standalone audit** — not a rerun of the current readiness report. Produce
`docs/qa/SECOND_PRE_RELEASE_AUDIT.md`. It must cover **at minimum these screens**, each with
a pass/fail verdict and evidence:

1. Worker dashboard
2. Detailed provider profile
3. Job creation (full screen)
4. Job quotation
5. Job tracking
6. MTN MoMo payment screens
7. Escrow payment screens
8. Login and registration
9. Worker verification flow
10. Map view
11. Admin dashboard

For each: can a real user complete the stated task? What breaks? What is dishonest? What is
missing? Where is the evidence?

The audit must state a verdict — **READY** or **NOT READY** — and justify it. Given §4.1–4.3,
expect NOT READY unless you have genuinely fixed discovery, quotations and dispatch.

---

# SECTION 22 — ADMIN DASHBOARD REVIEW

**Objective:** Review the operator side with the same rigour as the consumer side.
**Required result:** Verification queue (can an admin approve/reject safely and is it
audited?) · dispute resolution (evidence visible, decision recorded?) · job oversight ·
user management (no PII leakage) · payment reconciliation · an audit trail for every
privileged action.
**Constraint:** never approve a real verification record and never write to production.
Prepare findings and a fix plan; implement what can be implemented safely locally.

---

# SECTION 23 — TESTING

- **Unit tests** for every resolver, mapper, validator and state machine you touch —
  especially the geography resolver (T5), the taxonomy→category mapping (T12), the trust-badge
  semantics (T20), and the status vocabulary reconciliation (T33).
- **Firestore rules tests** in the emulator for every rule you change: worker can read open
  jobs; worker cannot read others' assigned jobs; client cannot read unrelated jobs; quotes
  are readable only by the two parties.
- **Instrumentation / emulator UI tests** for the five core journeys: discover → quote →
  accept → pay (sandbox) → complete → review; and worker: verify → availability → find job →
  quote → complete.
- **Regression:** the existing suite must stay green. Report the exact command and the exact
  counts. **Do not claim green without running it** — a previous round found the suite could
  not run without `npm ci` first.
- **No new standalone emulator test files** — append to the existing
  `functions/test/handlers.emulator.mjs`.
- Never leave a failing or mutated test in the repo.

---

# SECTION 24 — DOCUMENTATION SET

Produce these, each dated, each honest about what is and is not verified:

| Document | Contents |
|---|---|
| `docs/GEOGRAPHICAL_DATA_REPORT.md` | Source, provenance, extraction method, level-by-level counts, reconciliation table against §4.7, the missing-CSV blocker and the derived-key decision, integration design, size budget, test results. |
| `docs/GEOGRAPHICAL_INTEGRATION_REPORT.md` | How T5 landed: files changed, the shared source of truth, the cascading picker, migration of legacy district values, before/after evidence for the "District District" defect. |
| `docs/UI_UX_IMPLEMENTATION_REPORT.md` | Screen-by-screen: before → after, the approved IA mapped to what was built, every OBS id resolved, screenshots. |
| `docs/qa/SECOND_PRE_RELEASE_AUDIT.md` | The Section 21 audit, with verdict. |
| `docs/ui-ux-audit/screenshot-index.md` | T7. |
| `docs/ui-ux-audit/audit-observations.md` | T8. |
| `CHANGELOG` entry | Dated summary of every change, grouped by task id. |
| `DECISIONS` entries | At minimum: escrow truthfulness (T41), status-vocabulary reconciliation (T33), offline conflict policy (T50), derived geographic key (T3), sheet→full-screen conversions (T44). |

Register every new document in `docs/DOCUMENT_MAP.md` — the documentation guard fails
otherwise, and it must pass.

---

# SECTION 25 — FINAL REPORT FORMAT

Deliver a single report in **exactly these 22 points**, in order:

1. What was actually built, in plain language.
2. What changed versus the previous state.
3. Files added, modified and deleted (counts, plus the notable ones by name).
4. Geographical data: source, levels extracted, counts, reconciliation result.
5. Geographical integration: how it reached the UI, and the end-to-end proof.
6. Dashboard IA: each of the nine approved elements, present or not.
7. Provider card: each of the nine required fields, present or not.
8. Onboarding: how the two-idea constraint was met.
9. Trust and safety: which indicators exist and what each is sourced from.
10. Job lifecycle: creation, quotation, tracking — and whether a quote now reaches a client.
11. Discovery: whether a worker can now see open work (and the evidence).
12. Payments: what is integrated, what is sandbox-only, what is honestly unavailable.
13. Escrow and wallet: the truth as implemented.
14. Navigation and full-screen conversions.
15. Dark mode: coverage, and any remaining white surfaces.
16. Low-end performance: measured before/after.
17. Offline behaviour: what survives airplane mode.
18. Second pre-release audit: verdict and the screens that failed.
19. Admin dashboard review findings.
20. Tests: exact commands, exact counts, exact failures.
21. Status of all 50 tasks, using the fixed vocabulary.
22. Blockers, what each needs, and what you would do next.

---

# SECTION 26 — STATUS VOCABULARY

Use **exactly** these six values. No synonyms, no "mostly done", no "largely complete".

| Status | Meaning |
|---|---|
| **COMPLETE** | Built, tested, evidence attached, and verified in the stated environment. |
| **IMPLEMENTED** | Code is in place and compiles/runs, but not yet verified end to end. |
| **PARTIAL** | Some of the requirement is met; name precisely which parts are missing. |
| **BLOCKED** | Cannot proceed for a stated external reason. Name the reason and what it needs. |
| **NOT STARTED** | Work has not begun. |
| **NOT APPLICABLE** | The requirement does not apply here, with the reason argued. |

**IMPLEMENTED is not COMPLETE.** Do not promote a status without the evidence.

---

# SECTION 27 — DEFINITION OF SUCCESS

This programme succeeds when **all** of the following are true:

1. **A resident can find a real specialist** by service, location and distance, and see an
   honest profile with the nine required card fields.
2. **A worker can discover and quote for a job** — the quote reaches the client, proven by a
   real test.
3. **A job can be created in a full-screen flow**, with formatted amounts, honest validation
   and offline recovery.
4. **Every money-related label matches reality** — supported networks only, no M-Pesa, no
   fake escrow, no invented balances.
5. **Trust is visible and consistent** across cards, profiles and settings.
6. **The whole app works in dark mode** with no white surfaces.
7. **A low-end phone on poor 3G** can load screens quickly, retry cleanly, and hold a draft
   offline.
8. **The geography is real** — 146 districts and every level beneath, from the verified
   register, with no duplicated or hardcoded lists.
9. **The second pre-release audit is written** with a justified verdict.
10. **All 50 tasks carry an honest status**, every claim is evidenced, and every blocker is
    named.

Anything less than this is an incomplete programme, and must be reported as such.

---

# SECTION 28 — FINAL INSTRUCTION

Begin with T1. Work through all fifty items and every following section in order, taking the
independent path whenever an item is blocked. Do not stop to ask permission for ordinary
work. Do not stop after the audit. Do not describe what you intend to do — do it, then report
what you did, with evidence, in the 22-point format.

Where you cannot verify something, say so plainly. A truthful "BLOCKED, here is why" is worth
more than a confident invention. Nothing in this product may claim a capability it does not
have.

**Proceed.**
