# Requirement status audit — all assignments

Date: 2026-12-11 · Branch `arena/15535ed2-skills-exchange` · HEAD `f52ebba` (== `origin/main`, PR #218 squashed)

This file is the Phase-1 inventory. It is deliberately blunt: a requirement is only
`IMPLEMENTED_AND_VERIFIED` when its acceptance criteria are met **and** something has executed to prove it.
Backend functions without a reachable screen are not complete. Screens without a secure backend are not
complete. Passing units are not proof of a working integration.

## Evidence levels used in this audit

| Level | What it means here | Established how |
|---|---|---|
| Source exists | The code is present | reading the file |
| Tests pass (backend) | `functions npm test` green **locally executed** | 1789/1789 on 2026-12-11 |
| Rules pass | Firestore emulator rules suite | CI job, green on `f52ebba` |
| Kotlin compiles | `:app:compileDebugKotlin` | **CI now proves this** (was static-only before) |
| APK builds | `:app:assembleRelease` with R8 | **CI now proves this** |
| Device | Runs on a physical handset | **not available in this environment** |
| External integration | Real provider round-trip | **not permitted by the assignment** |

## Baseline measured at the start of this round

| Check | Result |
|---|---|
| `functions npm test` | **1789 / 1789 pass** at `f52ebba`; **1878 / 1878** in this tree |
| `tsc` build | clean |
| Guards | **122 / 123** (`check_lint_report` needs a JDK; accepted) |
| Android compile + unit tests | **PASS in CI** on `f52ebba` |
| Release build (R8 + shrink) | **PASS in CI** on `f52ebba` — the last COMMITTED state, not this tree |
| Firestore rules tests | **PASS in CI** on `f52ebba`; the 157-test suite in this tree has **never run** (no JDK/emulator here) |
| Working tree | **DIRTY BY DESIGN** — this round's work is deliberately uncommitted (the assignment forbids commits and pushes). Nothing below is verified by CI |
| prd.json | 335 stories — DONE 226, NOT_STARTED 62, VERIFICATION_PENDING 22, IN_PROGRESS 16, UNVERIFIED 9 (unchanged this round) |
| Unit tests (this tree) | `functions`: **1878/1878 pass** locally; Kotlin: **never compiled** |
| Static guards | **122/123 pass** locally; `check_lint_report` needs a JDK-built lint report |

> **Read the column headed "Test evidence" as evidence about the SOURCE, not about a shipped build.**
> The distinction this audit is required to keep: source exists ≠ tests pass ≠ rules pass ≠ Kotlin
> compiles ≠ APK builds ≠ device works ≠ provider integration ≠ production. Everything added in this
> round clears the first two bars and no others.

---

## Requirements 37–50 (the additional-requirements brief)

| ID | Requirement | Status | Backend | Android UI | Security | Test evidence | Missing work |
|---|---|---|---|---|---|---|---|
| 37 | Saved workers, prior hires, rebook, availability, repeat detection | **PARTIALLY_IMPLEMENTED** | `savedWorkers.ts` + 2 callables | `SavedWorkersSheet` wired, drawer entry | `saved_workers` owner-only rule + emulator test | 9/9 backend, rules test green in CI | **No rebook path**: no callable creates a *new* job from a prior hire; no availability check before rebooking; no repeat-client view for workers; no simultaneous-booking test |
| 38 | Referrals | **PARTIALLY_IMPLEMENTED — rewards gated** | `referrals.ts`, 3 callables, `REWARD_AMOUNTS` empty | `InviteFriendsSheet` | server-only rules, unreadable index | 22/22 + rules test | Rewards need a **business decision** (amount + qualifying action). Correctly refuses to pay. |
| 39 | Completion evidence, separate from arrival PIN | **IMPLEMENTED_BUT_UNVERIFIED** | `completionEvidence.ts` (pure) + `fileCompletionEvidence` + `getJobEvidence`; the release core now gates on it | `EscrowAndProofSheet` evidence block + override; worker filing routed through the server | `job_evidence` server-only rule + test; release gate in the CORE, so the `createMoMoPayout` alias cannot bypass it | 25 pure + 1878/1878 overall | **Phase-1 called this MISSING and was too harsh**: before/after photos existed but were written client-side only (`ProofPhotoRecorder` → local Room row, mirrored best-effort) and `releaseEscrowToWorker` never read them. The server-side record, the job/slot binding and the release gate are new and tested; the Kotlin is uncompiled (no JDK) and the rules tests never ran (no emulator) |
| 40 | Worker performance dashboard | **IMPLEMENTED_BUT_UNVERIFIED** | `workerPerformance.ts` (pure: completions, attributed cancellations, thresholded rate) + `getWorkerPerformance` callable | `ProviderDetailSheet` performance block | customer cancellations excluded from the rate, by test | 19 pure + 1853/1853 overall | **The fairness fix is verified; the UI is not** (no JDK). `worker_stats` still stores only the rating aggregate -- completions are computed per request from jobs |
| 41 | Search and discovery | **IMPLEMENTED_BUT_UNVERIFIED** | pure `WorkerFilter` | derived criteria + `DiscoveryControls` + empty state | n/a (read-only) | 14 JVM tests **now execute in CI**, 21 assertions re-derived | Verify on device; "specific service" filter not distinct from category |
| 42 | API reliability / durable events | **IMPLEMENTED_AND_VERIFIED (backend)** | `eventQueue.ts`, webhook retention, sweeper | n/a (server) | queue unreadable/unwritable by clients | 18/18 + negative control; rules test green | Operator screens for dead-letter inspection; settlement replay needs its own design (deliberately not built) |
| 43 | Backup and restore drills | **PARTIALLY_IMPLEMENTED** | `functions/src/restoreValidation.ts` (pure, 25 tests) + `scripts/verify_restore.mjs` (CLI + selftest, CI-wired) | `docs/ops/DEPLOY_AND_ROLLBACK.md` §4a procedure + §4b validation | validation is executable and refuses a bad restore, a production target, and unbuilt indexes | 25 node:test + 1 selftest | **No drill has been executed and none is claimed**: no export bucket, no schedule, no retention policy, no scratch project. The VALIDATION is tested; the RECOVERY PATH is not, and an untested path is not a capability. **BLOCKED** on paid infrastructure + credentials |
| 44 | QA and release management | **PARTIALLY_IMPLEMENTED** | CI: builds, tests, rules, static analysis, secret scan, SBOM | — | signing key generated per run | full CI on `f52ebba` | Documented approval gate, versioning/notes discipline, staging vs prod separation, rollback runbook |
| 45 | Multi-language (Luganda) | **PARTIALLY_IMPLEMENTED** | `res/values` + `res/values-sw` (Swahili, draft) | `xml/locales_config.xml` + `android:localeConfig`, so the Android 13+ per-app picker can now offer a language at all | 189 inline literals migrated to resources across 19 files; `check_formatParity` added; `check_locale_config.mjs` (both directions) | 185 inline sentences left across eight spellings (was 605); 905 `stringResource` calls; 902 string resources; en/sw parity | **Luganda absent and BLOCKED on a native-speaker reviewer**, not on engineering: 606 drafted Luganda strings in money and verification flows would mislead people in their own language. Swahili is unreviewed |
| 46 | Low-data mode | **MISSING** | — | — | — | none | Compression, dimensions, lazy load, pagination, caching, offline states, measurement |
| 47 | Equipment and materials | **MISSING** | — | — | — | none | Requirements per profession, provider responsibility, estimates, quotation integration |
| 48 | Emergency and safety reporting | **IMPLEMENTED_BUT_UNVERIFIED** | `incidentReporting.ts`, `enforcement.ts`, `reportIncident`, `getSafetyAppealQueue`, `decideSafetyAppeal` | `SafetyIncidentSheet` + `SafetyAppealQueueSheet` + drawer entries | reporter-only read rule + test; capability `incident.investigate`; grant *and* refusal both `recordSensitiveRead` | 38/38 enforcement + 1798/1798 overall | UI never compiled (no JDK locally, no push authorised) — the backend queue logic and its 9 tests are verified, the Kotlin is not |
| 49 | Announcements | **IMPLEMENTED_BUT_UNVERIFIED** | `announcements.ts` (pure) + 4 callables (`getAnnouncements`, `acknowledgeAnnouncement`, `publishAnnouncement`, `withdrawAnnouncement`, `listAnnouncementHistory`) | `AnnouncementsSheet` (reader) + composer/history sheet + 2 drawer entries + unread badge | `announcements` read-only-to-signed-in, `announcement_reads` owner-only + server-written; 2 new rules tests; `announcement.publish` capability | 26 pure + 2 rules tests + 1834/1834 overall | **No JDK locally and no push authorised**: Kotlin never compiled, rules tests never run under the emulator. Backend logic and validation are verified; UI and rules are not. Push delivery untested (no FCM project) |
| 50 | Export removal + privacy rights | **IMPLEMENTED_BUT_UNVERIFIED** | `exportMyData` gated on VERIFIED request | privacy sheet asks instead of downloads; `DataAccessQueueSheet` + drawer entry (operator half) | `data_access_requests` rules + test | 15 unit + rules test + handler test rewritten to assert 4 refusals | Admin decision workflow exists as callables; **no operator screen** for granting/refusing |

## Phase 3 items (earlier mega-assignment)

| Item | Requirement | Status | Notes |
|---|---|---|---|
| A | Redis / temporary live location | **PARTIALLY_IMPLEMENTED** | `locationPrivacy.ts` exists (pure); no live-location store, no TTL presence, no geosearch. **Paid Redis explicitly forbidden** → preparation only |
| B | Feature flags / remote config | **PARTIALLY_IMPLEMENTED** | referenced in `index.ts`; no client integration, no group targeting, no kill switch |
| S3 | Worker incapacitated mid-job (failure scenario 3) | **PARTIALLY_IMPLEMENTED** | `workerIncapacity.ts` (pure, 25 tests): job marked at-risk, timers and money frozen, proportional settlement recommendation, abuse signals for the reviewer | none — no callable and no support queue | no schema yet (see `MAINTENANCE`-style collection naming in the note) | 25 node:test | **No transport and no UI.** The wording (`MEDICAL_EMERGENCY_NOTICE` says it does not call an ambulance) and the decision rules are tested; nothing can raise or read a report yet |
| S8 | Support impersonation (failure scenario 8) | **PARTIALLY_IMPLEMENTED** | `supportImpersonation.ts` (pure, 21 tests): the never-asks sentence, code purpose binding, inbound number classification, report routing | 3 strings added to the app | none | 21 node:test | **No UI and no callable.** The two real bugs found here both said "not us" about OUR OWN number, which is the direction that helps an attacker |
| C | Maintenance mode | **IMPLEMENTED_BUT_UNVERIFIED** | `maintenanceMode.ts` (pure) + `enterMaintenanceMode` / `exitMaintenanceMode` / `getMaintenanceStatus`; converged into the SAME `writeRefusal` decision point as T46/T47 rather than a parallel one; payout CORE gated on `payments.payout` (alias cannot bypass); NEW_WORK enforced in the `jobs` create RULE, which is the only place that can refuse a client-written job | `MaintenanceModeSheet` + drawer entry (per-capability, reason, expected end, reopen, OVERDUE first) | `maintenance_windows` server-only; `platform.maintenance` (super_admin); window ids only to an account that may reopen; grant AND refusal audited; mirror written in both directions so a reopen actually reopens | 35 pure + 1990/1990 overall; the 7 escrow-release emulator tests that caught the unregistered-flag defect now cover it end-to-end | **The Kotlin was never compiled in the working environment** (no JDK) at the time this row was written; CI has since compiled it and run the JVM unit tests (`Compile and unit tests` green on 2026-12-11), which proves it compiles and the 903 JVM tests pass — it does NOT prove the switch was exercised on a device, because no test drives `MaintenanceModeSheet`. **The rules tests never ran locally**; CI runs them green. MESSAGING and ONBOARDING are shown LOCKED with a reason and refused by `maySuspend`, because a switch nothing consults would announce an outage that does not happen. `platform_config` remains client-writable by an admin, so an admin could write the projection directly; that is pre-existing and unchanged. **DEFECT FOUND AND FIXED in review of this PR:** the payout gate was wired to `payments.payout`, which had never been added to `FLAG_REGISTRY` -- and `isEnabled` fails CLOSED on an unknown key, so on any deployment that had configured nothing every escrow release was refused "This feature is not available right now". Seven emulator tests caught it; the unit tests could not, because they only ever passed registered keys. Fixed by registering the flag (separately switchable from collections, because the two halves fail in opposite directions) and by a new test that fails if a maintenance-mapped key is ever unregistered again. This is exactly the class of bug a "passing unit suite" does not prove absent |
| D | Appointment scheduling | **MISSING** | no scheduling module |
| E | Quotations and financial documents | **PARTIALLY_IMPLEMENTED** | quotes exist; invoices/receipts/monthly statements unverified here |
| F | Personal data and account management | **IMPLEMENTED_BUT_UNVERIFIED** | correction requests, deletion, consent withdrawal present; admin screen missing |
| G | Dynamic service catalogue | **IMPLEMENTED_BUT_UNVERIFIED** | 125 services / 5 categories claimed; admin mutation path unverified |
| H | Identity verification + controlled corrections | **IMPLEMENTED_AND_VERIFIED (rules)** | identity lock + correction request; rules tests cover the lock |
| I | Cancellations, no-shows, disputes | **PARTIALLY_IMPLEMENTED** | dispute + appeal exist (REM-121); no-show/cancellation-fee lifecycle unverified |
| J | Payments and financial integrity | **PARTIALLY_IMPLEMENTED** | MoMo collection + webhook + queue; Airtel not implemented; escrow is a **local ledger, not a licensed escrow** — wording must not overclaim |
| K | Auth and account recovery | **IMPLEMENTED_BUT_UNVERIFIED** | phone/Google auth, recovery review callables; **device verification impossible here** |
| L | Offline mode and sync | **PARTIALLY_IMPLEMENTED** | Room + pending-action drain exist; restart recovery tested in-memory only |
| M | Notifications | **PARTIALLY_IMPLEMENTED** | FCM + SMS fallback; dedup/cancellation partial. **No real SMS permitted** |
| N | Administration and support | **PARTIALLY_IMPLEMENTED** | many callables; **missing operator screens**: appeal decision, data-access decision, dead-letter queue, announcements |
| O | Legal, privacy, user protection | **PARTIALLY_IMPLEMENTED** | notices + consent receipts exist; **needs qualified legal review** — cannot be claimed complete by this agent |
| P | Scalability, pricing, fraud | **MISSING** | no load model, no cost analysis, no abuse budget |
| Q | Accessibility, compatibility, testing | **PARTIALLY_IMPLEMENTED** | a11y strings/font sizes; **no device testing possible in this environment** |

## Phase 4 scenarios

20 scenarios required. Backend-side ones (#12 double webhook, #19 suspended worker, #20 capability
escape) already have coverage from prior rounds. The remainder need device or operator UI that does not
exist yet. Tracked in `TASKS.md` as they are built.

---

## The gap that keeps recurring: a secure backend with no operator screen

Four capabilities are **server-complete and unreachable by a human**:

1. ~~`decideSafetyAppeal` — Req 48~~ **done: queue listing + operator screen + drawer entry**
2. `decideDataAccessRequest` — Req 50
3. the dead-letter queue — Req 42
4. announcements — Req 49 (nothing at all yet)

This is the assignment's own warning: *"a registered callable does not prove a usable screen exists."*
Attacking it is the highest-value work available, because each is a **rights or safety function** that
currently depends on someone calling a function by hand.

## Priority for this round

1. **Operator screens** for the four unreachable capabilities (safety > privacy > reliability > comms).
2. **Req 49 announcements** end to end, since nothing exists.
3. **Req 39 completion evidence** — the second-largest true gap.
4. **Req 40 dashboard fields** with fair calculations.
5. **Req 44 release discipline** (documented, executable without publishing).
6. Everything else as budget allows, respecting Phase 8 limits.
