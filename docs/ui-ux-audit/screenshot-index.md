# Screenshot Index

**Programme:** Skills Exchange improvement programme (T7)
**Date:** 2026-11-24
**Source:** Google Drive folder `Skills Exchange ` (trailing space), id
`1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF`
**Local copies:** `docs/ui-ux-audit/reference-screenshots/`

The folder contains 26 items: 5 screenshots of the running app, 20 reference photographs
(`IMG_4630`–`IMG_4649`, 1.0–2.6 MB each), and the Uganda administrative-units PDF.
The 5 screenshots are indexed below. The 20 photographs are catalogued in §2.

> **Evidence class:** these are **physical-device** screenshots supplied by the owner
> (status-bar clock, battery, signal and gesture navigation are all present, and content
> renders differently from the current source tree in at least one place — see OBS-011).
> They are *not* emulator captures produced in this session. No emulator or `adb` device is
> available in this environment.

---

## 1. App screenshots

### `01-account-drawer.jpg`
| Field | Value |
|---|---|
| Original name | `Screenshot_20261207-140037_Skills Exchange.jpg` |
| Drive id | `1_BQXHUgJrCYM7xZsXdVffKZe5uYgr06C` |
| Size | 245,677 bytes |
| Screen | Account / settings drawer, opened over the dashboard |
| Flow step | Client, authenticated, worker verification not completed |
| What the user can do | Read profile, see sign-in and ID status, switch worker mode, pick theme, reach MoMo/Escrow, profile photo, job history, National ID, SOS, admin, disputes, safety, data export, privacy, Google link, delete account, sign out |
| Observed defects | OBS-001 (duplicated district suffix), OBS-002 / OBS-003 (truncated strings), OBS-004 (content under status bar), OBS-006 (KYC "Not verified" vs "Pending" contradiction) |
| Should look like | A full-screen account surface with complete sentences, one unambiguous KYC state, and correct insets (T47) |

### `02-settings-list.jpg`
| Field | Value |
|---|---|
| Original name | `Screenshot_20261207-140044_Skills Exchange.jpg` |
| Drive id | `1s9E0k8hxLPE8ugU749c0wFlE32TusKKn` |
| Size | 237,783 bytes |
| Screen | Same drawer, scrolled to the lower half |
| Flow step | Same as above |
| What the user can do | Reach dispute arbitration, safety desk, data export, privacy, Google sign-in, delete account, sign out; read app version |
| Observed defects | OBS-002 (every label ends in a dangling ` &`), OBS-003 (subtitles clipped mid-sentence), OBS-004, OBS-005 (version `v2.4.0` vs `version.properties` 1/1.0.0), OBS-007 (admin-only rows visible as "Locked" to a non-admin) |
| Should look like | Grouped sections, complete strings, admin rows hidden rather than teased (T47) |

### `03-dashboard-locked.jpg`
| Field | Value |
|---|---|
| Original name | `Screenshot_20261207-140048_Skills Exchange.jpg` |
| Drive id | `1YegigHyOkxQ14i3K73fBpmfMZsB6Mj9u` |
| Size | 268,413 bytes |
| Screen | Dashboard, scrolled — worker verification gate |
| Flow step | Authenticated user who has not completed worker verification |
| What the user can do | Read the three-step activation checklist, start verification, pan the category rail, change radius, toggle "Verified Only" |
| Observed defects | OBS-008 (no search bar — the required "find specialist" entry point is absent), OBS-009 (FAB overlaps the primary CTA), OBS-010 (category chip clipped at right edge, "Gardening" half-visible), OBS-012 (verification gate occupies the discovery surface) |
| Should look like | The nine-element IA of T9–T16, with the verification gate as a banner or card rather than a full-screen takeover |

### `04-dashboard-unscrolled.jpg`
| Field | Value |
|---|---|
| Original name | `Screenshot_20261207-140054_Skills Exchange.jpg` |
| Drive id | `1QsepTrr20fF2zLkMaKerKVO16ynW7tqf` |
| Size | 258,714 bytes |
| Screen | Same dashboard, unscrolled |
| Flow step | Same as above |
| What the user can do | Same as above |
| Observed defects | OBS-008, OBS-009, OBS-010. **Note:** bottom-nav labels render correctly here (`Providers`, `Map View`, `Job Status`), so the truncated `oviders` / `Map View` seen in `03` is a **transient overlay artefact**, not a persistent layout bug. Recorded honestly rather than inflated. |
| Should look like | Same target as `03` |

### `05-job-creation-sheet.jpg`
| Field | Value |
|---|---|
| Original name | `Screenshot_20261207-140108_Skills Exchange.jpg` |
| Drive id | `1aO83xlchn_aqs4yZU2Ln52VXLLPTPqAC` |
| Size | 147,833 bytes |
| Screen | "Post micro-job request — Step 1 of 3" |
| Flow step | Job creation, step 1 of 3 |
| What the user can do | Speak a request, pick a category, enter title, description, budget, hours, rate, urgency, materials, then Continue |
| Observed defects | **OBS-013 (launched as a half/full-height sheet, not a full screen — drag handle at top, rounded corners, dimmed backdrop)**; OBS-010 (category chip "Cle…" clipped); OBS-014 (unformatted amounts "120", "60.0" with no thousands separators or currency affordance); OBS-015 (`Continue` disabled with no stated reason and no required-field indication); OBS-016 (derived "Rate (UGX/hour)" is a computed read-only field presented as editable-looking) |
| Should look like | The full-screen three-step flow of T31, with formatted UGX amounts, inline validation and a reason for any disabled control |

---

## 2. Reference photographs

Twenty photographs `IMG_4630.JPG` … `IMG_4649.JPG`, 1,020,791 – 2,608,176 bytes, added to the
folder on the same date as the screenshots.

**Status: catalogued, not yet interpreted.** They are large JPEGs (a 3:1 size ratio versus the
screenshots) and were not visually inspected in this pass. Per the operating rules they must
not be described as UI reference material until someone has actually looked at them.

**Required next action:** open all twenty, classify each as one of
`target-design` / `competitor` / `field-photo` / `unrelated`, and record the classification in
this file before any of them is used to justify a design decision.

---

## 3. Coverage gaps

| Gap | Consequence |
|---|---|
| No screenshot of a **populated** provider listing or provider card | T18's nine-field card cannot be checked against a real render; only against source |
| No screenshot of the **map** | T35 has no visual baseline |
| No screenshot of any **payment** screen | T40–T42 have no visual baseline |
| No screenshot of the **worker dashboard** in its verified state | T29 half-unseen |
| No screenshot of **login / registration** | T26 unverified visually |
| No `uiautomator` dump for any screen | Exact bounds, content descriptions and accessibility metadata are unavailable |

These gaps are recorded so that no later report claims visual verification it does not have.
