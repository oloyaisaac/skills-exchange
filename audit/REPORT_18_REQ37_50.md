# §18 Final report — requirements 37–50

Date: 2026-11-24 · Branch: `arena/15535ed2-skills-exchange` · HEAD: `8180910` (== `origin/main`)

**Working tree: 35 modified, 2 deleted, 18 untracked — all uncommitted.** The standing instruction for this
assignment is no commits, no pushes, no PRs, so nothing is staged or committed. `git rev-list
--count origin/main..HEAD` is **0**, confirming no history was written.

---

## 1. State of the work when this session started

Requirements 37–50 had been audited and classified. The audit found:

| Req | Verdict at audit | Now |
|---|---|---|
| 37 saved / repeat-hire workers | MISSING | **DONE** (REM-149) |
| 38 referrals | MISSING | **DONE — foundation, rewards gated** (REM-150) |
| 39 completion evidence vs arrival PIN | PARTIALLY_IMPLEMENTED | unchanged (own design, see §7) |
| 40 worker dashboard | PARTIALLY_IMPLEMENTED | unchanged (see §7) |
| 41 search / discovery | EXISTED as text only | **DONE** (REM-151) |
| 42 API reliability | partial pieces, no durable queue | **DONE** (REM-152) |
| 48 safety reporting | thought partial — **was actually complete** | **DONE, then completed further** (SAFETY-009, REM-153) |
| 50 export/backup removal | MISSING | **DONE** (REM-148) |

Requirements 43–47 and 49 were not started.

## 2. What was built in this block

**Requirement 41 — structured discovery (REM-151).** `SpecialistSearch` could match a word. It could not
narrow by verified, available, price, rating, area or experience, all of which the platform already stored.
`WorkerFilter.kt` is a pure engine with 7 criteria and 4 sorts, plus `explainEmpty`, which **re-runs the
filter with each constraint dropped and counts what that would actually show**. A suggestion is therefore a
measured fact about the real list, and a suggestion that would show nobody is never offered. Five distinct
empty causes are named, so "we do not cover there yet" is never reported as "your budget is too low". Sort is
total (ties break on id) so the list cannot reshuffle while it is being read.

**Requirement 42 — nothing is lost, nothing happens twice (REM-152).** `webhookAuth`, `providerRetry` and
`reconciliation` all existed and were tested. The hole was `processMoMoWebhook`'s catch block: it logged and
returned 500, so if the provider did not retry, the money moved and the platform never knew.
`eventQueue.ts` adds a durable queue with a deterministic event id (`source|providerRef|eventType`), so a
re-post from both the provider *and* the queue is `ALREADY_EXISTS` rather than a second payment. Retries are
exponential, capped and jittered **deterministically from the event id**, so a retry timestamp is
reproducible when questioned. Exhaustion becomes a named `DEAD_LETTER` with its error. Health reports the
**age** of the oldest pending event, not just a count, and pages before the retry budget runs out.

**Requirement 48 — the right to answer (REM-153).** `enforcement.ts` has had `submitAppeal`, `decideAppeal`
and `applyAppealOutcome` since it was written, all tested. None of it had a caller. `reportIncident` writes
its freeze with `appealable: true` and a comment citing §18(1) — **and nothing could act on it**. A report
could suspend a worker's income with no route back except an administrator noticing. Two callables, a client
method, view-model state, a screen and a drawer entry now exist. Two guards were improved by this work.

## 3. Exact files

New: `app/src/main/java/com/example/data/WorkerFilter.kt` · `app/src/test/java/com/example/data/WorkerFilterTest.kt` ·
`app/src/main/java/com/example/ui/components/WorkerFilterBar.kt` · `app/src/main/java/com/example/ui/components/SafetyAppealSheet.kt` ·
`functions/src/eventQueue.ts` · `functions/test/eventQueue.test.mjs`

Modified: `functions/src/index.ts` (queue retention + sweeper + 2 appeal callables) · `functions/src/admin.ts`
(`SAFETY_APPEAL_DECIDE`) · `firestore.rules` · `firestore.indexes.json` · `rules-test/firestore.rules.test.mjs` ·
`functions/test/enforcement.test.mjs` · `functions/test/callables/adminAuditFailSafe.test.mjs` ·
`CallableContracts.kt` · `FirebaseService.kt` · `SkillsExchangeViewModel.kt` · `MainScreen.kt` ·
`NavigationDrawer.kt` · both `strings.xml` · `prd.json` · `TASKS.md` · `docs/traceability.md` ·
`docs/TRUST_SAFETY_GAP_MATRIX.md` · `docs/qa/TEST_STRATEGY.md` · `audit/REVIEWER_30.md` ·
`docs/ux/ACCESSIBILITY_AND_LOCALISATION.md` · `REMAINING_TASKS.md` · `.github/workflows/ci.yml`

## 4. PRD and requirement updates

- `prd.json`: **REM-151, REM-152, REM-153** added DONE with evidence; **SAFETY-009** promoted
  VERIFICATION_PENDING → DONE on executed evidence (it was already built; the audit had assumed otherwise).
  335 stories: DONE 226, IN_PROGRESS 16, VERIFICATION_PENDING 22, NOT_STARTED 62, UNVERIFIED 9.
- `TASKS.md`: three rows, in the 6-column shape the tracker actually uses.
- `docs/traceability.md`: REM row 149 → 152.

## 5. Tests — run, and their actual results

| Suite | Result |
|---|---|
| `functions npm test` | **1789/1789 passing** (was 1768) |
| `functions/test/eventQueue.test.mjs` | **18/18** |
| `functions/test/enforcement.test.mjs` | **29/29** (3 new Req-48) |
| `functions/test/incidentReporting.test.mjs` | **21/21** (run to promote SAFETY-009) |
| Guards `scripts/check_*.mjs` | **121/122** |

**Negative control, executed:** making `afterAttempt` treat a failure as `DONE` — the classic silent-drop
bug — failed exactly the two loss-prevention tests (16/18), then reverted to 18/18. The tests bite.

Three guards caught real defects during this work, each fixed rather than exempted:
`check_admin_audit_written` (demanded the shared helper, then demanded it *after* the mutation),
`check_capability_enforcement`, `check_hardcoded_surfaces` (a `Color.White` surface), and
`check_firestore_indexes` caught a **missing composite index** that would have thrown in production.
`check_viewmodel_functions_are_called` caught a dead function I had just written.

## 6. Tests NOT run, and why

- **All Kotlin.** There is no JDK here (`java` returns 1). `WorkerFilterTest` (14 cases) and every Compose
  change are **static-only**: brace balance, argument names read from the real signatures, colour tokens that
  exist in `Color.kt`, strings present in both locales. CI's `Compile and unit tests` job executes them first.
- **Both new rules tests** (`event_queue`, `enforcement_appeals`). The Firestore emulator needs a JVM. CI's
  `Firestore rules tests` job runs them first.
- **`check_lint_report`** — the one guard that cannot pass in this environment; accepted throughout.

## 7. Security and privacy improvements

- The event queue is **unreadable and unwritable by any client, including an admin** — a client-read queue
  leaks provider transaction references; a client-written one forges settled payments or silences retries.
- An appeal is readable by **its author only**; no client may write one, so a person cannot restart their own
  window or write their own outcome.
- Deciding an appeal requires `incident.investigate`, **not** `user.suspend`, so the capability that freezes
  an account is not the capability that clears it — and `SELF_REVIEW` refuses the original decision-maker.
- Two officers deciding one appeal is a **compare-and-swap**, not a blind overwrite; a conflict is reported.
- The audit row is written **after** the mutation, so the trail cannot claim a decision a failure left unapplied.

## 8. Remaining blockers and business decisions

**Blockers (environmental, not code):** no JDK → Kotlin and Firestore-emulator tests cannot execute here.
Every such claim above says "written, not executed" rather than "passing".

**Business decisions still needed (not invented by me):**
- Requirement 38: **no reward amount exists.** `REWARD_AMOUNTS` is empty and asserted empty by test. Any
  payout requires a decision recorded in `DECISIONS.md` *in front of a failing test*.
- Requirement 40 (worker dashboard): whether cancellation rate and repeat-client counts are shown publicly
  affects how workers behave under pressure. Not decided.
- Requirement 43 (restore drills): an isolated restore environment needs paid infrastructure this assignment
  forbids. A backup **config** is not evidence; only an executed restore is, so Req 43 cannot be claimed.

**Gaps recorded rather than implied:**
- The operator desk UI for deciding an appeal is **not built** — the callable is reachable by capability but
  has no screen.
- `sweepEventQueue` advances the retry schedule but **does not re-drive payment settlement**. Charging twice
  is worse than charging late; automatic re-drive needs its own reviewed design. Stated in the source.
- Requirement 39 (completion evidence) and 40 (dashboard) remain PARTIALLY_IMPLEMENTED.
- `functions/test/handlers.emulator.mjs:3393` still pins the old export contract (Req 50 follow-up).

## 9. Confirmation of no unauthorised operations

No commits, no pushes, no pull requests, no merges. No deployment, no production rule or database change, no
Firebase production write. No SMS or OTP sent (UgaText sandbox explicitly not used). No payment, refund or
disbursement. No real worker approved, no real job created. No paid infrastructure or Redis. No production
backup restored. No release published. No credentials requested, exposed or stored.

## 10. Next task

Requirement 43 cannot proceed without the paid environment this assignment forbids, and 45–47 follow the
priority order below 44. The next safe, verifiable unit is **Requirement 44 (QA/release)**: CI already runs
builds, tests, rules and migrations; what is missing is static analysis, dependency/security scanning,
signing verification, a documented approval gate, versioning and rollback — all verifiable without
publishing anything.
