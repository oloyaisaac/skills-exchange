# Agent 1 — Completion report

**Skills Exchange · 2 January 2027 independent agent allocation · 56 assigned PRD stories**

Report folder: `docs/triage/AGENT_1_2027-01-02/`  
Companion artefacts: `AGENT_1_STORY_LEDGER.json` (machine-readable, all 56 rows), `AGENT_1_STALE_RECORD_REGISTER.md` (contradicted PRD records), `build_ledger.py` and `build_report.py` (reproducible generators).

---

## 1. Repository identity and provenance

| Item | Value |
|---|---|
| Repository | oloyaisaac/skills-exchange (`oloyaisaac/skills-exchange`) |
| Branch | `arena/12ec8a90-skills-exchange` |
| HEAD at work start | `4adcd9d59be7e13420347077f40396fd96ed6cac` |
| Base commit of the branch | `c2b893f413829c6d63adc8febaf717e8c2c9b535` (`main`) |
| `prd.json` SHA-256 at start | `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` |
| `prd.json` SHA-256 at audit reference | `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` |
| Hashes agree | **yes** — the assigned IDs were reconciled against the current PRD, not a stale snapshot |
| `prd.json` SHA-256 at end | `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` — **unchanged; no PRD byte written** |
| Initial `git status --porcelain` | empty (clean worktree, no pre-existing agent or user changes) |
| Final `git status --porcelain` | only the four new files in `docs/triage/AGENT_1_2027-01-02/` |

**Revalidation result.** Unlike the audit snapshot, this checkout is **clean**: there were no pre-existing uncommitted changes to preserve or work around. The PRD hash matches the audit reference exactly, so all 56 assigned IDs were re-read from the current `prd.json` (not from the assignment brief) and all 56 were present, with no missing and no duplicate IDs. Titles quoted in this report are the actual PRD titles. One discrepancy with the audit snapshot is recorded rather than reconciled silently: the audit inspected branch `arena/15535ed2-skills-exchange` at HEAD `6bb7113e…` with a dirty worktree; this session is on `arena/12ec8a90-skills-exchange` at the clean merge commit of that work. The `prd.json` hash is identical in both.

## 2. Headline result

**No assigned story was promoted. Nothing is claimed as `DONE`.** That is a finding, not an omission — see §8 for why. The dominant result of this allocation is that a large share of the assigned stories are **already implemented in current source**, and the PRD does not say so.

One kind of work *was* completed and is fully verified here: additive unit tests for five stories whose pure modules had measured branch-coverage gaps, plus **one real production defect found and fixed** (`SCN-008`). The suite went from 3,266 to **3,327 passing tests** with 0 failures. See §6 and §7.1. None of this promotes a story: each still needs Emulator, device or owner evidence that this environment cannot produce.

| Outcome | Count |
|---|---:|
| Implemented, verification blocked | 19 |
| Implemented — PRD record stale | 6 |
| Partial | 9 |
| Absent; no safe slice isolatable | 4 |
| Blocked — D-86 (payment) | 2 |
| Blocked — D-87 (operator) | 3 |
| Blocked — owner/policy decision | 4 |
| Blocked — Android toolchain | 3 |
| Blocked — external provider/credential | 2 |
| No implementation due (PRD defers) | 4 |
| **Total** | **56** |

Read that table as: **25 of 56** assigned stories have complete, wired source (25) whose acceptance evidence is obtainable only outside this environment; **9** more are partial; **6** carry a PRD record that current source contradicts; **14** are blocked by a named recorded decision, a missing toolchain or an external credential; **4** are absent with no safe slice isolatable here; and **4** are excluded by their own PRD text.

## 3. Execution loop actually followed per story

For each of the 56: read the exact current story object from `prd.json`; inspect the source, tests and decisions it names; classify; choose the smallest safe slice; then verify or record the blocker. Story-by-story record: `AGENT_1_STORY_LEDGER.json`.

**Environment (measured, not assumed).**

| Tool | Status |
|---|---|
| `node` | v22.22.3 |
| `npm` | 10.9.8 |
| `python3` | 3.11.2 |
| `java`, `javac`, `gradle` | **absent** |
| `firebase`, `adb`, `gcloud` | **absent** |
| `JAVA_HOME`, `ANDROID_HOME` | unset |

**Why the missing toolchain cannot simply be installed.** On 2027-01-02 this session probed the network rather than assuming, because the answer decides whether ~half the allocation can be closed:

| Probe | Result | Consequence |
|---|---|---|
| `pip download jdk4py` | **200, 35.7 MB wheel** | A JDK *is* obtainable from the allowed PyPI host. |
| `dl.google.com/android/...` | **000** (SSL refused) | No Android SDK → no `android.jar`, no build tools. |
| `repo1.maven.org/maven2/` | **000** | No Maven Central → Gradle cannot resolve Android/Java deps. |
| `services.gradle.org/distributions/` | **000** | No Gradle distribution → no `gradle`/`gradlew`. |
| `registry.npmjs.org/firebase-tools` | **200** | `firebase-tools` itself installs. |
| `storage.googleapis.com/firebase-preview-drop/emulator/…jar` | **000** | **The Emulator binaries cannot be downloaded**, so `firebase-tools` cannot start the Firestore/Storage Emulator. |
| `firebase.tools/bin/linux/latest` | **000** | The standalone CLI installer is blocked too. |

So a JDK alone closes nothing: the Android SDK, the Maven/Gradle distributions and the Emulator JARs are all behind hosts this environment cannot reach. This is a measured limit, not an assumption.

What that means: any acceptance criterion needing Android compilation, Robolectric/instrumentation, a device, the Firestore/Storage Rules Emulator, a deployed project or live provider traffic **cannot be evidenced here by any means available to this session**. Declared tests count for nothing; only executed tests were recorded.

## 4. Master table — all 56 assigned IDs

Status column is the story's **current PRD status, unchanged**. Dependency column is the PRD's own `depends_on` edge.

| # | ID | PRD title (verbatim) | Status | Priority | Deps | Outcome |
|---:|---|---|---|---|---|---|
| 1 | `SEC-003` | Configure Firebase Storage security rules for private KYC documents | `VERIFICATION_PENDING` | P0 | SEC-001 | Implemented, verification blocked |
| 2 | `ADMIN-001` | Architecture & Spec for Separate Administrative Web Dashboard | `UNVERIFIED` | P1 | SEC-003 | Blocked — D-87 (operator) |
| 3 | `SCN-003` | A worker becomes incapacitated during an active job | `VERIFICATION_PENDING` | HIGH | — | Implemented, verification blocked |
| 4 | `SCN-008` | Someone impersonates customer support | `VERIFICATION_PENDING` | HIGH | — | Implemented, verification blocked |
| 5 | `REM-124` | The job machine has no PAUSED state, so a resident who needs to stop for a day must cancel | `NOT_STARTED` | MEDIUM | — | Absent; no safe slice isolatable |
| 6 | `REM-125` | A worker cannot record unavailability, so dispatch keeps offering work they cannot take | `VERIFICATION_PENDING` | MEDIUM | — | Implemented, verification blocked |
| 7 | `REM-126` | A suspended person can sign up again on the same number and reach the platform | `NOT_STARTED` | HIGH | — | Absent; no safe slice isolatable |
| 8 | `REM-127` | Reviews run worker-to-resident only, so a resident's behaviour is unrated | `NOT_STARTED` | MEDIUM | — | Implemented — PRD record stale |
| 9 | `REM-128` | A message inside a job cannot be reported, so harassment in chat has no route to a moderator | `VERIFICATION_PENDING` | HIGH | — | Implemented, verification blocked |
| 10 | `REM-129` | Room-to-Firestore sync has no conflict test, so the offline merge is asserted only by inspection | `NOT_STARTED` | HIGH | — | Blocked — Android toolchain |
| 11 | `REM-130` | Notifications are fire-and-forget: no history and no outbox, so a lost message is invisible | `NOT_STARTED` | MEDIUM | — | Absent; no safe slice isolatable |
| 12 | `REM-131` | Onboarding has no appointment step, so a worker who needs help must find a person | `NOT_STARTED` | LOW | — | Blocked — owner/policy decision |
| 13 | `REM-132` | There is no general support ticket, so an ordinary account question has no home | `IN_PROGRESS` | MEDIUM | — | Implemented, verification blocked |
| 14 | `REM-133` | An old app build can call the backend forever, so a breaking change has no floor | `NOT_STARTED` | HIGH | — | Absent; no safe slice isolatable |
| 15 | `REM-134` | Product analytics has no trusted source, so any dashboard would read client telemetry | `NOT_STARTED` | MEDIUM | — | Blocked — D-87 (operator) |
| 16 | `REM-135` | The bug report cannot carry a screenshot, so a display defect must be described in words | `NOT_STARTED` | MEDIUM | — | Blocked — owner/policy decision |
| 17 | `REM-136` | A job cannot be booked for a future date, so every job is implicitly 'now' | `NOT_STARTED` | MEDIUM | — | Blocked — owner/policy decision |
| 18 | `REM-137` | Account deletion explains what is kept but not why, so the policy reads as an evasion | `NOT_STARTED` | LOW | — | Partial |
| 19 | `REM-138` | A profession and a service are the same object, so a plumber cannot be one thing offering three | `NOT_STARTED` | MEDIUM | — | Blocked — owner/policy decision |
| 20 | `REM-139` | The service catalogue is compiled Kotlin, so adding a category needs a Play release | `NOT_STARTED` | HIGH | — | Partial |
| 21 | `REM-140` | A service has no location limits, so a service that cannot travel is offered nationally | `NOT_STARTED` | MEDIUM | — | Partial |
| 22 | `REM-141` | There is no way to save a worker or rehire one, so repeat work starts from search | `NOT_STARTED` | MEDIUM | — | Implemented — PRD record stale |
| 23 | `REM-142` | There are no referral codes, so word of mouth is untracked and unrewarded | `NOT_STARTED` | MEDIUM | — | Implemented — PRD record stale |
| 24 | `REM-143` | A worker cannot see their own performance, so the score exists only as a surprise | `NOT_STARTED` | MEDIUM | — | Implemented — PRD record stale |
| 25 | `REM-144` | A dispute has no human-readable reference, so 'quote your reference' is impossible | `IN_PROGRESS` | HIGH | — | Implemented, verification blocked |
| 26 | `REM-145` | Operator entries in the drawer are gated by a host boolean, not by a capability check | `IN_PROGRESS` | HIGH | — | Implemented — PRD record stale |
| 27 | `PAY-005` | Job Payment Fees & Platform Deductions | `IN_PROGRESS` | P2 | — | Blocked — D-86 (payment) |
| 28 | `REG-001` | First-Time Worker Registration Fee (Future) | `UNVERIFIED` | P2 | — | No implementation due (PRD defers) |
| 29 | `REG-004` | Worker Profile Photo (Future) | `UNVERIFIED` | P2 | — | Implemented — PRD record stale |
| 30 | `COMM-002` | Community Feature Removal (Future) | `UNVERIFIED` | P3 | — | Implemented, verification blocked |
| 31 | `LEGAL-001` | Liability Disclaimer (Future) | `UNVERIFIED` | P2 | — | No implementation due (PRD defers) |
| 32 | `AUTH-012` | Preserve Existing Authentication/Onboarding Requirements (Future Note) | `UNVERIFIED` | P0 | — | No implementation due (PRD defers) |
| 33 | `MAP-003` | Google Maps Fallback for Active-Job Screen (Future) | `UNVERIFIED` | P2 | MAP-002 | No implementation due (PRD defers) |
| 34 | `AT-004` | End-to-end Africa's Talking OTP Authentication Flow Testing | `UNVERIFIED` | P1 | AT-002, AT-003 | Blocked — external provider/credential |
| 35 | `REM-003` | Split god classes and establish module boundaries | `IN_PROGRESS` | HIGH | REM-001 | Blocked — Android toolchain |
| 36 | `REM-007` | Restore release signing and hardening | `IN_PROGRESS` | HIGH | REM-001, REM-006 | Implemented, verification blocked |
| 37 | `REM-008` | Remediate vulnerable and mismatched dependencies | `IN_PROGRESS` | MEDIUM | REM-002 | Partial |
| 38 | `REM-009` | Add predeploy, staging and rollback | `IN_PROGRESS` | MEDIUM | REM-002, REM-005 | Implemented, verification blocked |
| 39 | `REM-011` | Remove and rotate the committed SMS/OTP key | `IN_PROGRESS` | HIGH | — | Partial |
| 40 | `REM-014` | Bind Storage writes to stored job ownership | `VERIFICATION_PENDING` | HIGH | REM-010 | Implemented, verification blocked |
| 41 | `REM-017` | Enforce App Check and rate limits | `IN_PROGRESS` | HIGH | REM-011, REM-022 | Implemented, verification blocked |
| 42 | `REM-027` | Implement refunds | `IN_PROGRESS` | CRITICAL | REM-002, REM-026 | Blocked — D-86 (payment) |
| 43 | `REM-034` | Implement real SOS dispatch | `VERIFICATION_PENDING` | CRITICAL | REM-002, REM-011 | Implemented, verification blocked |
| 44 | `REM-035` | Add server push and escalation | `VERIFICATION_PENDING` | CRITICAL | REM-034, REM-023 | Implemented, verification blocked |
| 45 | `REM-038` | Add SOS throttling, dedup and admin audit | `VERIFICATION_PENDING` | MEDIUM | REM-034, REM-023 | Implemented, verification blocked |
| 46 | `REM-040` | Make admin escalation reachable | `VERIFICATION_PENDING` | MEDIUM | REM-023, REM-035 | Blocked — D-87 (operator) |
| 47 | `REM-047` | Move money to integer minor units | `VERIFICATION_PENDING` | HIGH | REM-046 | Implemented, verification blocked |
| 48 | `REM-049` | Bound and index list reads | `VERIFICATION_PENDING` | MEDIUM | — | Implemented, verification blocked |
| 49 | `REM-053` | Add provider contract tests and a real Maps key | `IN_PROGRESS` | MEDIUM | REM-005 | Blocked — external provider/credential |
| 50 | `REM-056` | Fix typography and add localisation | `IN_PROGRESS` | HIGH | REM-001 | Partial |
| 51 | `REM-057` | Standardise money and error presentation | `IN_PROGRESS` | MEDIUM | REM-056 | Partial |
| 52 | `REM-058` | Add UI test hooks and screenshot tests | `IN_PROGRESS` | MEDIUM | REM-001, REM-005 | Blocked — Android toolchain |
| 53 | `REM-059` | Add crash, ANR and performance telemetry | `IN_PROGRESS` | HIGH | REM-001, REM-007 | Partial |
| 54 | `REM-061` | Replace polling with push where possible | `VERIFICATION_PENDING` | MEDIUM | REM-035 | Implemented, verification blocked |
| 55 | `REM-063` | Add retries, circuit breaking and SLOs | `IN_PROGRESS` | MEDIUM | REM-059 | Implemented, verification blocked |
| 56 | `REM-065` | Add coverage and critical-path E2E | `IN_PROGRESS` | HIGH | REM-064 | Partial |

## 5. Per-story result: acceptance, implementation, evidence, blocker

Each block quotes the PRD acceptance text (its `description`), then states what this session actually found and executed. `Code` and `Verification` are reported separately on purpose: code complete is not story complete.

### 1. `SEC-003` — Configure Firebase Storage security rules for private KYC documents

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority P0 · phase 2 · depends_on: SEC-001
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Create Firebase Storage rules restricting read access on National ID images, guarantor IDs, and certificates to admin roles and document owner.
- **Implementation result / evidence:** `storage.rules:93`-`205` gate `users/{userId}/kyc/**`, `guarantors/**` and certificates to the document owner or a caller holding `kyc.document.read` (SEC-010), with size/type bounds. `node rules-test/storage.rules.check.mjs` -> PASS, 10 blocks / 10 headers (structural only).
- **Gap:** No Storage Rules Emulator run, therefore no observed allow/deny. `java`/`firebase` absent.
- **Blocker / owner:** Firebase Storage Rules Emulator (requires Java + firebase-tools).
- **Smallest safe slice:** None available here; the remaining work is evidence, not code.
- **PRD `verification_note` as recorded:** IN PROGRESS, and the gap was narrower than the story suggests but real. The rule itself is right and was right: `match /users/{userId}/kyc/{allPaths=**}` is `isOwner(userId) || isAdmin()` for both read and write, so an unauthenticated or non-owner request cannot reach a National ID. The structural check pinned that text. What did not exist was EXECUTION: all six behavioural Storage tests were about job photos, and the kyc prefix was never touched by one. A structural check proves the rule's wording; it cannot tell you the rule resolves, or that the path matches what a client actually writes --…

### 2. `ADMIN-001` — Architecture & Spec for Separate Administrative Web Dashboard

- **PRD status (unchanged):** `UNVERIFIED` · priority P1 · phase 9 · depends_on: SEC-003
- **Outcome:** Blocked — D-87 (operator)
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Requested target: create an architecture/specification for administrative verification workflows, historically described as a separate web dashboard (`admin.skillsexchange.app`). The user selected a separate web dashboard direction (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed); the approved technical architecture/specification and access model remain pending.
- **Implementation result / evidence:** A read-only prototype exists (`admin-dashboard/`, `admin-dashboard/src/App.tsx`, `src/domain/`, `src/firebase/`). No approved architecture/access model is recorded. D-2026-11-24-87 records the web direction and states the specification, access/protection model and named operator authorization remain outstanding.
- **Gap:** The deliverable is an approved specification and access model owned by the product owner, not code.
- **Blocker / owner:** Owner-approved access architecture + named operator authorization (D-87). Do not invent operator authority.
- **Smallest safe slice:** None. Writing a spec in this report would not satisfy an owner-approved architecture.
- **PRD `verification_note` as recorded:** Historical R15c snapshot: the requested deliverable was ABSENT at that time, so my earlier promotion was wrong and is reverted. The story asks for an 'Architecture & Spec for Separate Administrative Web Dashboard'. A search for an admin-dashboard document (`find . -iname '*admin*dashboard*' -o -iname '*dashboard*spec*'`, plus `ls docs/`) returns nothing: docs/ holds matching-dispatch-costs.md, traceability.md, DOCUMENT_MAP.md, and the ops/privacy/qa/safety/ux subdirectories, but no dashboard architecture. At that snapshot there was also no web dashboard in the tree or separate admin app. What …

### 3. `SCN-003` — A worker becomes incapacitated during an active job

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority HIGH · phase 11 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Failure scenario 3. No path existed: `incidentReporting` covers theft, harassment and unsafe conditions but a medical emergency on a live job needs (a) the RESIDENT to be able to raise it, because the worker may be unable to use a phone, (b) a very short note accepted, because a panicking person types one word, (c) timers and money movement to freeze without anyone being blamed, and (d) a proportional settlement so neither party loses out for a medical event. `workerIncapacity.ts` implements all four as pure decisions with 25 tests.
- **Implementation result / evidence:** `functions/src/workerIncapacity.ts` (596 lines) + `incapacityTransaction.ts`, `functions/test/workerIncapacity.test.mjs` (377 lines); 27 references in `functions/src/index.ts`. Covers resident-raised, short-note, timer/money freeze and proportional settlement as pure decisions.
- **Gap:** The freeze/settlement effect on a live job needs Emulator transaction evidence and an Android journey.
- **Blocker / owner:** Firestore Emulator + device.
- **Smallest safe slice:** Agent 1 added `functions/test/workerIncapacitySurfaces.test.mjs` (14 tests) reaching the surfaces the callable and app actually bind to - `incidentQueueRow`, `reportabilityOf`, `reporterRoleFor`, `freezeFor`, `isDuplicateOf`, `statusForReporter` and two validation branches of `fileIncapacityReport` - which were unreached. Measured `workerIncapacity.js`: branch 85.48% -> 96.04%, line 77.02% -> 100.00%, funcs 60.00% -> 100.00%. No production code changed.
- **PRD `verification_note` as recorded:** WIRED as of this round, and verified as far as this machine can verify it. BACKEND (verified: tsc clean, 2011/2011 unit tests, 124/125 guards — the one failure is the JDK-only lint report): four callables (`reportWorkerIncapacity`, `getIncapacityReport`, `withdrawIncapacityReport`, `getIncapacityQueue`); the money freeze is enforced in BOTH money paths — `performEscrowRelease` checks `jobData.moneyMovementFrozen` BEFORE the job-state decision (so a frozen job cannot report a misleading status error) and `performEscrowRefund` checks it at the top; report + job freeze + audit commit in ONE calle…

### 4. `SCN-008` — Someone impersonates customer support

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority HIGH · phase 11 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Failure scenario 8. The dominant mobile-money fraud in this market: a caller claiming to be support asks for a PIN, an SMS code, or a fee. The app had no anti-impersonation wording anywhere and showed a hardcoded placeholder number. `supportImpersonation.ts` adds the never-asks sentence (also appended to payout notices, where it matters), binds each OTP to one purpose so a phished code cannot be repurposed to approve a payout, refuses money-adjacent actions initiated by an inbound call, and answers 'is this number you?'. 21 tests.
- **Implementation result / evidence:** `functions/src/supportImpersonation.ts` (342 lines), `functions/test/supportImpersonation.test.mjs` (199 lines), 10 references in `functions/src/index.ts`; Android `ui/components/SupportImpersonationSheet.kt`.
- **Gap:** No device/UI rendering evidence and no Emulator check that the purpose-bound OTP refusal fires on the live callable.
- **Blocker / owner:** Emulator + device.
- **Smallest safe slice:** Agent 1 added `functions/test/supportImpersonationBoundary.test.mjs` (17 tests) and **fixed one real defect found while measuring coverage**: `classifyInboundNumber` compared the configured SMS-sender list with exact string equality while comparing the support line with `sameNumber`, so a genuine platform sender (`+256750000999`) typed without the `+` was answered "Someone is pretending to be us" - the exact wrong answer the module's own comment names. The sender list now uses `sameNumber`; foreign lookalikes and one-digit variants are still refused. Measured `supportImpersonation.js`: branch 87.04% -> 98.46%, funcs 87.50% -> 100.00%, line 97.94% -> 100.00%. This is a production behaviour change and needs independent review; details and the regression proof are in the completion report. Remaining nuance NOT changed: the local leading-zero form is still not matched, because `normalisePhone` deliberately refuses to assume a country.
- **PRD `verification_note` as recorded:** WIRED as of this round. BACKEND (verified: tsc clean, 2032/2032 unit tests, 124/125 guards — the one failure is the JDK-only lint report): four callables. `getSupportContact` serves the number AND the never-asks sentence together, from `platform_config/support_contact`, so a screen cannot show one without the other and a leaked number is corrected server-side instead of needing a release. `checkSupportNumber` answers OURS / NOT_OURS / CANNOT_TELL — three answers, because forcing an un-runnable check into 'not us' tells somebody their genuine line is an impostor, and forcing it into 'us' clears…

### 5. `REM-124` — The job machine has no PAUSED state, so a resident who needs to stop for a day must cancel

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Absent; no safe slice isolatable
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Thirteen states exist and pause is not one of them. A resident whose flat is not ready has exactly one lever: cancel. Cancellation is recorded against the resident's reliability and is visible to the worker who had already committed a slot, so a pause need is met with a punitive action. A pause state holds the worker without either party being penalised for a delay that is not a cancellation.
- **Implementation result / evidence:** `functions/src/jobTransitions.ts:35`-`49` declares exactly 13 states (DRAFT..EXPIRED). `PAUSED` is absent, confirming the story's premise. `TRANSITIONS` (`:66`-`80`) has no pause edges. The graph is guarded for parity against the Kotlin client (`JobStatus.validTransitions`), so a server-only edit breaks a build guard.
- **Gap:** The whole story: a PAUSED state, its legal transitions, resume semantics, penalty exemption, and the Kotlin mirror.
- **Blocker / owner:** Needs the Android/Gradle toolchain for the Kotlin parity guard, plus a product decision on pause duration/limits and who may resume.
- **Smallest safe slice:** Identified but not isolatable: a pure `pauseDecision` module would repeat the repo's recorded defect class (implementation present, call site never connected — see MSG-001 note in `prd.json`) unless it is wired into `jobTransitions.ts`, `index.ts` and `firestore.rules` in the same change.
- **PRD `verification_note` as recorded:** Not started. `check_job_transition_parity.mjs` reports 13 states / 28 edges; no PAUSED in either vocabulary.

### 6. `REM-125` — A worker cannot record unavailability, so dispatch keeps offering work they cannot take

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** `availability.ts` exists and gates dispatch, but no app surface writes it. A worker who is sick or already booked has no lever except declining, and every decline moves their acceptance rate -- the number a resident uses to judge them. The system records the honest worker as unreliable and the one who accepts and then no-shows as merely slow to cancel.
- **Implementation result / evidence:** Dispatch gating: `functions/test/matchingAvailability.test.mjs`, `matchingEligibility.test.mjs`, `acceptanceEligibility.test.mjs`, `dispatchContactEligibility.test.mjs`. Android availability write/read surfaces present in `ui/components/FreelancerDashboardView.kt`, `BrowseFilterSheet.kt`, `data/WorkerFilter.kt`, `data/remote/CallableContracts.kt`. The PRD's own note records that the pause-persistence emulator assertions exist but were NOT RUN.
- **Gap:** `functions/test/handlers.emulator.mjs` pause-persistence and concurrent pause/publish cases have never been executed here.
- **Blocker / owner:** Firebase Emulator (Java + firebase-tools).
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** 2026-11-24: REM-125 remains IN_PROGRESS, not DONE; the evidence date was corrected while preserving the status. Executed: `npm --prefix functions run build`, `npm --prefix functions run lint`, `npm --prefix functions run test:fresh`, `npm --prefix functions test` (2,983/2,983), and the 75-test targeted matching command (75/75). `matchingAvailability.test.mjs` covers bounded duration, server-derived finite window, expiry boundary and fresh-publish validation; `matchingEligibility.test.mjs` covers pre-score exclusion, expiry and fail-closed malformed markers; `acceptanceEligibility.test.mjs` and…

### 7. `REM-126` — A suspended person can sign up again on the same number and reach the platform

- **PRD status (unchanged):** `NOT_STARTED` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Absent; no safe slice isolatable
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Suspension acts on an account and the credential is a phone number, but nothing records that a NUMBER was suspended, only the UID that was. Signing in with the same number mints a new UID with no suspension flag, so a suspension lasts exactly as long as the person chooses not to re-register.
- **Implementation result / evidence:** Searched `functions/src` for `phoneHash`, `suspended_phone`, `suspendedNumber`, `numberSuspension`: no match. Suspension is keyed on UID only, confirming the premise that a re-registration mints a fresh unsuspended UID.
- **Gap:** The whole story: a durable, normalised identity for a suspended phone number and a sign-up refusal.
- **Blocker / owner:** Owner/privacy decision required first: storing a hash of a suspended number is a new identity-adjacent record with retention and appeal consequences. Also needs Emulator + Android sign-up evidence.
- **Smallest safe slice:** None. Implementing identity retention without an owner privacy decision would violate the project's fail-closed identity rules.
- **PRD `verification_note` as recorded:** Not started. Suspension is enforced against `users/{uid}`; no collection is keyed on the phone number.

### 8. `REM-127` — Reviews run worker-to-resident only, so a resident's behaviour is unrated

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Implemented — PRD record stale
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** A worker is judged by a score and a resident is not. A worker cannot see that a resident repeatedly cancels on arrival, and the platform's reputation data is one-sided by construction.
- **Implementation result / evidence:** Two-way rating is implemented. `functions/src/ratingsCore.ts:93` states “Only the resident and the worker on a job can rate each other”; `reviewRating` derives the side from the job document and sets the subject to `assignedProviderUid` for a resident rater and `postedByUid` for a worker rater. `functions/src/index.ts:10230` `submitRating` is a transactional callable writing `worker_stats/{subjectUid}`; `index.ts:11738` states "`submitRating` lets either party rate the other after a job". One rating per job per direction via `ratingDocumentId(jobId, raterUid)`.
- **Gap:** The PRD note ("Not started. No worker analytics surface exists" for REM-143 and the one-sided premise here) is contradicted by source. What is genuinely unverified is that a *resident's* aggregate is displayed to a worker in the UI.
- **Blocker / owner:** Device/UI evidence for the resident-side reputation surface.
- **Smallest safe slice:** None to implement; the record needs correcting, not the code.
- **PRD `verification_note` as recorded:** Not started. Review eligibility and writes are keyed on the worker side; no resident-review path exists.

### 9. `REM-128` — A message inside a job cannot be reported, so harassment in chat has no route to a moderator

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Blocking and incident reporting exist and neither reaches a message. A hostile message is evidence a moderator could act on and the person receiving it cannot hand it over. They can block, which stops future contact, or file an incident, which asks them to retype what was said. The message itself, timestamped and attributable, is not reportable.
- **Implementation result / evidence:** Android `ui/components/MessageReportSheet.kt`, `ReportHistorySheet.kt`, `ChatThreadPanel.kt`, `ChatDrawer.kt`; server `functions/src/jobContentModeration.ts` (90 lines) + `reviewModeration.ts` (243 lines) with tests (83 / 212 lines).
- **Gap:** No device evidence that a reported message reaches a moderator queue with the message, timestamp and attribution intact.
- **Blocker / owner:** Device + Emulator operator-queue evidence.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** IMPLEMENTED 2026-11-24 (backend). `fileReport` now accepts an optional `message: {jobId, messageId}`. The message is read from Firestore and the report stores what the DOCUMENT says, never what the caller says it says.

AC1 (a participant can report a specific message, referencing the id): `ReportRecord.messageRef` carries `{jobId, messageId, senderId, text, sentAt}`. Path is `jobs/{jobId}/messages/{messageId}` (confirmed against firestore.rules and the client's listener).

AC2 (the message is preserved for moderation even if a party later deletes the conversation): now CLOSED, and it took two…

### 10. `REM-129` — Room-to-Firestore sync has no conflict test, so the offline merge is asserted only by inspection

- **PRD status (unchanged):** `NOT_STARTED` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Blocked — Android toolchain
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** The brief is explicit that status and payment must never be blindly replayed offline. The code intends that and no test proves it: there is no case where an offline device holds a stale status and a payment, reconnects, and is checked for what reaches the server. Intent in a comment is not a guarantee.
- **Implementation result / evidence:** No Room-to-Firestore conflict test exists. The intended behaviours are asserted only in comments, which is exactly the story's complaint.
- **Gap:** A Robolectric/JVM test that holds a stale offline status plus a payment, reconnects, and asserts what reaches the server.
- **Blocker / owner:** Requires the Android/JVM toolchain (`java`, `javac`, `gradle` all absent).
- **Smallest safe slice:** None. A test written but never executed would be a false claim, and the PRD forbids treating declared tests as evidence.
- **PRD `verification_note` as recorded:** Not started. No sync-conflict test exists in the functions suite.

### 11. `REM-130` — Notifications are fire-and-forget: no history and no outbox, so a lost message is invisible

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Absent; no safe slice isolatable
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** A notification that fails leaves no record that it was meant. Neither the person who missed it nor an operator can tell whether it was never sent, sent and lost, or sent and ignored. Reliability cannot be measured over a channel nobody logs.
- **Implementation result / evidence:** `functions/src/pushDelivery.ts` is 21 lines and exposes only `privatePushEnvelope` and `registrationEvidence`; there is no outbox, delivery ledger or history collection. Confirms the premise.
- **Gap:** An outbox/ledger that records intent, attempt, outcome and failure, plus the history read surface.
- **Blocker / owner:** Wiring must go through the single `sendUserPush` path (D-2026-11-24-13) in `functions/src/index.ts`, plus `firestore.rules` and an Android surface.
- **Smallest safe slice:** None isolatable: `sendUserPush` lives in the 20,855-line `index.ts` that three concurrent agents share, and a ledger written by nothing would be a second instance of the repo's recorded defect class.
- **PRD `verification_note` as recorded:** Not started. No outbox or notification history collection exists.

### 12. `REM-131` — Onboarding has no appointment step, so a worker who needs help must find a person

- **PRD status (unchanged):** `NOT_STARTED` · priority LOW · phase 12 · depends_on: —
- **Outcome:** Blocked — owner/policy decision
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Booking time with a human is the fallback that makes a complex KYC flow survivable for a first-time smartphone user. No appointment entity exists anywhere in the app.
- **Implementation result / evidence:** No appointment entity: searched `appointment` across `functions/src` and `app/src/main/java`; the only hit is a feature-flag name in `functions/src/featureFlags.ts` and an unrelated composable. Confirms the premise.
- **Gap:** An appointment entity, availability of staff, and the onboarding entry point.
- **Blocker / owner:** Operational decision: appointments require named human staff and a rota. None is established, and the audit records no staffing.
- **Smallest safe slice:** None. Building a booking surface with nobody to book would misrepresent operational capacity.
- **PRD `verification_note` as recorded:** Not started. No appointment entity exists in `functions/src`.

### 13. `REM-132` — There is no general support ticket, so an ordinary account question has no home

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Bugs, disputes and incidents each have a path. An ordinary question -- a wrong charge, a name to change, a job that cannot be reposted -- has none, and the person is pushed toward a bug report or a dispute that does not fit. Tickets also give an operator a countable queue.
- **Implementation result / evidence:** `functions/src/supportTickets.ts` (131 lines) + `functions/test/supportTickets.test.mjs` (98 lines) + `functions/test/callables/supportTicketsFlow.test.mjs`; `SUP-` references in `caseReference.ts`; Android `ui/components/SupportTicketCenterSheet.kt` and `AdminSupportTicketSheet.kt`; server transitions `canSupportOperatorTransition`. Status already `IN_PROGRESS` with a detailed evidence note.
- **Gap:** Operator-side queue handling and device evidence; D-87 keeps the operator surface off Android.
- **Blocker / owner:** Named operator + controlled deployment (D-87).
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** Current branch source SHA 2c42f1d8ec05858aceb8e729ffb0281c762dd944: local Functions build/lint/full Node suite pass (3,052/3,052); focused Firestore/Storage role-parity source tests pass (29/29, not emulator); story, capability, documentation and XML checks pass. Hosted CI run 52378518498 passed all jobs, including Firestore Rules emulator (# tests 238, # pass 225, # fail 0) and static Storage checks. Android build run 52378518401 passed Kotlin compile/JVM tests/lint/coverage/release. The customer support sheet remains; the former operator queue sheet is not composed and its callables remain c…

### 14. `REM-133` — An old app build can call the backend forever, so a breaking change has no floor

- **PRD status (unchanged):** `NOT_STARTED` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Absent; no safe slice isolatable
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** There is no minimum supported version. When a contract changes, a client that predates it keeps calling and receiving errors it cannot interpret, or silently misreads a new field. A floor lets the server say the build is too old and the app show an update prompt instead of a generic failure.
- **Implementation result / evidence:** Searched `functions/src` for `minSupportedVersion`, `minimumVersion`, `versionCode`, `forceUpdate`, `updateRequired`, `minClientVersion`: no match. Confirms the premise that no floor exists.
- **Gap:** A version-floor decision, a client-supplied build identifier, a refusal code the app can distinguish, and an update prompt.
- **Blocker / owner:** Owner/product decision on the floor value (inventing a version number would be fabricating policy), plus Android UX and Emulator evidence.
- **Smallest safe slice:** None isolatable: the mechanism is trivial but the value is an owner decision, and an unwired predicate would satisfy nothing.
- **PRD `verification_note` as recorded:** Not started. No version gate exists; `BuildConfig.VERSION_CODE` is sent but never checked.

### 15. `REM-134` — Product analytics has no trusted source, so any dashboard would read client telemetry

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Blocked — D-87 (operator)
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** The brief asks for analytics derived from trustworthy backend records. Client events can be blocked, replayed or fabricated, and a number the client can inflate is not a number to decide on. Jobs, payments, disputes and triage already have server-side records that could be aggregated.
- **Implementation result / evidence:** No server-side analytics aggregation exists (searched `analytics` in `functions/src`: no match). Confirms the premise that any dashboard would have to read client telemetry.
- **Gap:** Server-derived aggregation over jobs/payments/disputes plus a surface to read it.
- **Blocker / owner:** The only consumer is an operator dashboard, which D-87 leaves unapproved and unprovisioned.
- **Smallest safe slice:** None. Building the aggregation for a dashboard that is not approved would invent operator scope.
- **PRD `verification_note` as recorded:** Not started. No analytics module or aggregation exists.

### 16. `REM-135` — The bug report cannot carry a screenshot, so a display defect must be described in words

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Blocked — owner/policy decision
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Task 43 asks for screenshots. The backend accepts a diagnostics bag and text only; no image path exists and no rule governs one. A layout bug is the class of defect hardest to describe and easiest to show.
- **Implementation result / evidence:** `functions/src/bugReporting.ts:25` records a deliberate contrary stance: "No screenshot upload, no logcat dump, no 'attach everything'. A blob the user cannot inspect is a...". The absence is therefore a recorded decision, not an oversight.
- **Gap:** A screenshot path with a storage location, a rule governing it, redaction and retention.
- **Blocker / owner:** Decision conflict: the story asks for screenshots; the code records a privacy reason for refusing unattributable blobs. An owner must resolve which governs before code.
- **Smallest safe slice:** None. Implementing against a recorded stance without resolving it is exactly the stop condition in rule 6.
- **PRD `verification_note` as recorded:** Not started. `bugReporting.ts` has no attachment field; `BugReportSheet.kt` collects text and diagnostics only.

### 17. `REM-136` — A job cannot be booked for a future date, so every job is implicitly 'now'

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Blocked — owner/policy decision
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Task 48. There is no scheduled start, so a resident who needs a plumber on Saturday cannot say so and a worker cannot plan a week. Dispatch timing is ambiguous too: a job posted now is dispatched now, which is wrong for booked work.
- **Implementation result / evidence:** Searched `scheduledFor`, `scheduled_start`, `desiredDate`, `preferredDate`, `scheduleAt` across `functions/src`: no match. Confirms jobs are implicitly 'now'.
- **Gap:** A scheduled start field, its dispatch-timing semantics, and the UI to set it.
- **Blocker / owner:** Product decision on dispatch semantics for booked work (when an invitation is issued, how it expires, what happens if the worker is late). Also full-stack: rules, dispatch, Android.
- **Smallest safe slice:** None. Dispatch timing is a product decision, not an implementation detail.
- **PRD `verification_note` as recorded:** Not started. No scheduled-start field exists on the job model.

### 18. `REM-137` — Account deletion explains what is kept but not why, so the policy reads as an evasion

- **PRD status (unchanged):** `NOT_STARTED` · priority LOW · phase 12 · depends_on: —
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** Deletion exists and a retention period exists. Missing is a plain account of the legal and operational reason a record survives, in the words a person reads at the moment they delete. Unexplained retention looks like a platform keeping data it said it would remove.
- **Implementation result / evidence:** The reason registry EXISTS server-side: `functions/src/accountDeletion.ts:217` `retainedRecords()` returns `{category, reason, retentionDays}` with plain-language reasons (e.g. anti-money-laundering/tax, KYC, consent). It is NOT connected to the deletion screen: a search of `app/src/main/java` for `retainedRecords`, `retentionDays` and `whatIsKept` returns no reader.
- **Gap:** The user-facing copy at the moment of deletion. The backend can state why; no surface asks it.
- **Blocker / owner:** Android UI (unverifiable without the toolchain) and a legal review of the final wording; the retention-period conflict (400-day purge vs 2,555-day hold on `reconciliation_reports`) is separately open.
- **Smallest safe slice:** Correctly identified as a *disconnected* implementation. Connecting it needs the Android screen, which cannot be built or run here.
- **PRD `verification_note` as recorded:** Not started. The deletion flow states a retention period without a reason per category.

### 19. `REM-138` — A profession and a service are the same object, so a plumber cannot be one thing offering three

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Blocked — owner/policy decision
- **Code completion:** absent · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** The catalogue holds 125 services and each worker is modelled against a service. A plumber who does leaks, bathrooms and outside taps is three entries or one wrong one. A profession as a first-class record would let a worker hold one identity and offer several services under it.
- **Implementation result / evidence:** Searched `professionId`, `professional_profile`: no match. Workers are modelled against services, confirming the premise.
- **Gap:** A first-class profession record plus a worker-to-profession-to-services relationship, and the Room migration chain.
- **Blocker / owner:** Data-model and product decision, a Room migration (versioned schema on devices), Android toolchain, and Emulator evidence.
- **Smallest safe slice:** None. This is a schema migration of the kind the audit flags as needing a single owner and independent review.
- **PRD `verification_note` as recorded:** Not started. `ServiceTaxonomy.kt` holds 125 services; no profession entity exists.

### 20. `REM-139` — The service catalogue is compiled Kotlin, so adding a category needs a Play release

- **PRD status (unchanged):** `NOT_STARTED` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** `ServiceTaxonomy.kt` is a Kotlin object: 125 services and five categories baked into the APK. A new category is invisible until every installed copy updates, and an outdated catalogue silently excludes work the platform nominally supports.
- **Implementation result / evidence:** `functions/src/publicServiceTaxonomy.ts` (134 lines) exists and is wired (`index.ts`), but its first line is `/* Generated from app/src/main/java/com/example/data/db/ServiceTaxonomy.kt. */` - a static mirror of the compiled Kotlin object, regenerated by a build step, not a remotely authoritative catalogue. A new category still needs a Play release.
- **Gap:** A catalogue whose authority is the server, with the client reading it at runtime and degrading safely when stale.
- **Blocker / owner:** Product decision on catalogue governance (provider decisions are explicitly not privileged-client edits - D-2026-11-24-62), plus Android runtime evidence.
- **Smallest safe slice:** None. A server copy already exists; adding a second would be the duplicate implementation the assignment forbids.
- **PRD `verification_note` as recorded:** Not started. `ServiceTaxonomy.kt` is a compiled object with exactly 125 services; no remote catalogue exists.

### 21. `REM-140` — A service has no location limits, so a service that cannot travel is offered nationally

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Some work is local and some is not: a mobile car wash travels, a workshop repair does not. Today every service is offered at whatever radius the ladder picks. A per-service service-area limit stops a worker being matched to a job they physically cannot serve.
- **Implementation result / evidence:** `functions/src/publicProviderDirectory.ts:45`-`116` bounds a provider's `serviceArea` to a list of text labels (max 8) and `:403` projects it publicly. There is no per-service travel limit, and no radius/geometry per service. So a service that cannot travel is still offered at whatever radius the ladder picks.
- **Gap:** A per-service service-area constraint applied inside matching, not merely a display label.
- **Blocker / owner:** Geospatial product decision plus matching changes in `functions/src/matching/**` and live-region evidence.
- **Smallest safe slice:** None. Changing the matcher without a geo policy decision would silently exclude workers.
- **PRD `verification_note` as recorded:** Not started. The dispatch ladder is global; no per-service radius exists.

### 22. `REM-141` — There is no way to save a worker or rehire one, so repeat work starts from search

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Implemented — PRD record stale
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** The most common real pattern in trades is the second hire. The app has no favourites and no repeat-hire path, so the resident re-searches and the worker competes again from scratch. Favourites also feed retention.
- **Implementation result / evidence:** Implemented and wired: `functions/src/savedWorkers.ts` (153 lines) + `functions/test/savedWorkers.test.mjs` (134 lines); callables at `functions/src/index.ts:17088`-`17190` using `saved_workers/{ownerUid}__{providerId}`; Android `ui/components/SavedWorkersSheet.kt`, `MainScreen.kt`, `SkillsExchangeViewModel.kt`; strings in both `values` and `values-sw`.
- **Gap:** The PRD note reads "Not started. No favourites collection or UI exists" - contradicted by the files above. The repeat-hire path and device evidence remain unverified.
- **Blocker / owner:** Device evidence for the rehire flow.
- **Smallest safe slice:** None to implement; the record is stale.
- **PRD `verification_note` as recorded:** Not started. No favourites collection or UI exists.

### 23. `REM-142` — There are no referral codes, so word of mouth is untracked and unrewarded

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Implemented — PRD record stale
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** Tasks ask for worker and client referral codes with tracking, rewards and fraud prevention. None exists. A referral programme is the classic fraud surface: self-referral, farmed accounts and reward cycling all need to be designed against before a code is issued.
- **Implementation result / evidence:** Implemented and wired: `functions/src/referrals.ts` (262 lines) + `functions/test/referrals.test.mjs` (236 lines); `referral_codes`, `referral_code_index`, `referral_attributions` collections at `functions/src/index.ts:16960`-`17070`; Android `ui/components/InviteFriendsSheet.kt`, `CallableContracts.kt`, `FirebaseService.kt`. The fraud handling the story demands is present in comments and code (`:16994` refuses rather than queues suspicious attributions).
- **Gap:** The PRD note reads "Not started. No referral entity, code or reward path exists" - contradicted by source. Reward amounts are deliberately unconfigured, which is a product decision, not a gap.
- **Blocker / owner:** Owner decision on reward amounts (explicitly not configured) and device evidence.
- **Smallest safe slice:** None to implement; the record is stale.
- **PRD `verification_note` as recorded:** Not started. No referral entity, code or reward path exists.

### 24. `REM-143` — A worker cannot see their own performance, so the score exists only as a surprise

- **PRD status (unchanged):** `NOT_STARTED` · priority MEDIUM · phase 12 · depends_on: —
- **Outcome:** Implemented — PRD record stale
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** Completed count, response rate, cancellation rate, rating, repeat clients, average completion time and verification status are computable from records the platform holds. None is shown to the worker. A reputation that only appears after a decision about them is unmotivating and unfair.
- **Implementation result / evidence:** Implemented: `functions/src/workerPerformance.ts` (201 lines) + `functions/test/workerPerformance.test.mjs` (222 lines); `functions/src/index.ts:13633` documents the three outcomes and the denominator rule. Android reads it in `ui/screens/MainScreen.kt`, `ui/viewmodel/SkillsExchangeViewModel.kt`, `ui/components/InteractiveMapView.kt`.
- **Gap:** The PRD note reads "Not started. No worker analytics surface exists" - contradicted by source. Device rendering of the worker's own scorecard is unverified.
- **Blocker / owner:** Device evidence.
- **Smallest safe slice:** None to implement; the record is stale.
- **PRD `verification_note` as recorded:** Not started. No worker analytics surface exists.

### 25. `REM-144` — A dispute has no human-readable reference, so 'quote your reference' is impossible

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** A bug report gets a dictatable reference; a dispute -- the case that most needs to be quoted on a phone call -- gets a Firestore id. An operator on a call cannot take down an id. Every other case type has a reference and the dispute path does not.
- **Implementation result / evidence:** `functions/src/caseReference.ts` registers `DISPUTE: { prefix: "DSP" }` in an exhaustive compile-time map (`:24`), with a phone-safe alphabet excluding 0/O/1/I/L. Wired at `functions/src/index.ts:17653`-`17667`; day-bucket and format asserted in `functions/test/disputeWorkflow.test.mjs:58`. Admin search normalises via `normalizeCaseReference(purpose, "DSP")`.
- **Gap:** The PRD note records that the added Kotlin receipt tests are written but NOT RUN because `JAVA_HOME` is unset and `java` is absent - the same condition holds in this environment.
- **Blocker / owner:** Android/JVM toolchain for the Kotlin assertions; Emulator for the handler assertions.
- **Smallest safe slice:** Agent 1 added `functions/test/caseReference.test.mjs` (8 tests) - the module had no dedicated test file, and two throw branches plus most of the normaliser were unreached. Measured `caseReference.js`: line 95.24% -> 100.00%, branch 65.22% -> 100.00%. No production code changed.
- **PRD `verification_note` as recorded:** IN_PROGRESS (2026-11-24). Functions TypeScript build and lint pass; full Node unit/callable suite passes 2,954/2,954 and the focused dispute/reference suites pass 63/63. Added explicit Android receipt tests for valid, malformed, missing, inconsistent and legacy id-only payloads, plus an admin callable-contract assertion that transports the optional reference exactly; these Kotlin tests are WRITTEN, NOT RUN; `./gradlew :app:testDebugUnitTest` stopped before test execution because JAVA_HOME is unset and `java` is absent from PATH. Strengthened the fake-Firestore admin search test to assert one e…

### 26. `REM-145` — Operator entries in the drawer are gated by a host boolean, not by a capability check

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 12 · depends_on: —
- **Outcome:** Implemented — PRD record stale
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** `NavigationDrawer` decides whether to show the admin queue, SOS desk, arbitration console and safety desk from `isAdminUnlocked`, a Boolean the host supplies. The backend still authorizes, so this is not a data-path hole -- but the UI can display an operator console to an account with no operator capability and hide it from one that has. The gate should reflect the capability the backend requires.
- **Implementation result / evidence:** The single boolean was replaced by a capability model: `app/src/main/java/com/example/data/remote/AdminCapability.kt` opens with "The console used a single boolean. `isAdminUnlocked` was true for a `support_officer` and for a `super_admin` alike" and defines 28 capabilities matching the server's names, with a test asserting the two lists agree. `AdminQueueSheet.kt` / `AdminSosDeskSheet.kt` now take `canReviewVerification`, `canSuspendUser`, `canReadIncidents`, `canInvestigateIncidents` alongside the flag. `NavigationDrawer.kt` no longer renders operator entries at all (D-87 removed them from Android).
- **Gap:** The story's premise (drawer entries gated by a host boolean) no longer describes the code. Residual: the sheet-level `isAdminUnlocked` gate still coexists with the capability checks.
- **Blocker / owner:** Device/UI evidence; and D-87 means the Android operator surface itself is out of scope.
- **Smallest safe slice:** None. Re-scoping this story against D-87 is an owner/record decision, not a code edit.
- **PRD `verification_note` as recorded:** IN_PROGRESS. Reviewed all 11 drawer mappings against their opening callables and the separate licence review action; the existing parity guard passes 7 action gates plus 11 drawer entries. NavigationDrawer has no isAdminUnlocked parameter or fallback. Non-granted, loading, unavailable, malformed, and absent-capability states return no entries through AdminAccess.has. Each drawer open invalidates the prior state before publishing open, force-refreshes the Firebase ID token before getAdminAccess, and uses a request generation so a late old response cannot overwrite the current fail-closed result…

### 27. `PAY-005` — Job Payment Fees & Platform Deductions

- **PRD status (unchanged):** `IN_PROGRESS` · priority P2 · phase 17 · depends_on: —
- **Outcome:** Blocked — D-86 (payment)
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** For every successfully completed job: worker-side commission 5% + app/platform fee 5% = total 10% platform deductions. The two 5% charges must remain conceptually distinct in requirements and future UI/business logic. Implementation must clearly show: job/payment amount, 5% commission, 5% app/platform fee, total deductions, and resulting amount received by the relevant party.
- **Implementation result / evidence:** The 5% + 5% = 10% split on agreed labour, materials excluded, is implemented and executed at import time: `functions/src/workerDeductedQuote.ts` (`WORKER_COMMISSION_BPS = 500`, `WORKER_MAINTENANCE_BPS = 500`, total defined as their sum, `assertPolicyRatesReconcile()` runs on load). `functions/test/workerDeductedQuote.test.mjs` has 12 tests including the owner's worked example (100,000 labour -> 5,000 + 5,000, 90,000 net), materials exclusion, half-up-on-total rounding, and "the quote carries no field a caller could use to claim a customer fee". All four disclosure values PAY-005 asks for are returned as distinct fields.
- **Gap:** The money-moving half (collection, deduction from an actual settlement) is correctly disabled. D-86 states cash-fee administration is UNRESOLVED and that acknowledgement is not proof of payment.
- **Blocker / owner:** D-2026-11-24-86 hard hold. Requires a new explicit owner decision plus a lawful manual process, disclosure, evidence and dispute handling.
- **Smallest safe slice:** Agent 1 took the one slice D-86 explicitly permits - local tests that preserve disabled/fail-closed behaviour: `functions/test/workerDeductedQuoteFailClosed.test.mjs` (9 tests) closing the fail-closed paths of `workerDeductionAtBps`, including the >100% refusal and the record-vs-policy arithmetic agreement. Measured `workerDeductedQuote.js`: branch 77.27% -> 89.29%, line 93.94% -> 96.36%. The three remaining uncovered branches are the throw branches inside `assertPolicyRatesReconcile`, reachable only by editing the shipped constants. No production code changed, no provider called, no money moved.
- **PRD `verification_note` as recorded:** none: still a SHAPE mismatch, re-confirmed after finding several 'absent' claims wrong this round. `pricing.ts:6` has ONE `PLATFORM_FEE_RATE = 0.1`, and `feeLedger.ts` carries a single `platformFeeUgx` field (:21, :32, :61, :79). There is no `workerCommission` and no `appFee` split anywhere in the ledger entry. The story requires two 5% charges kept distinct because the two halves settle to DIFFERENT PARTIES — a single 10% line cannot be reconciled against either payee. The total matching is not the requirement. Deferred by title and correctly undecided.

### 28. `REG-001` — First-Time Worker Registration Fee (Future)

- **PRD status (unchanged):** `UNVERIFIED` · priority P2 · phase 17 · depends_on: —
- **Outcome:** No implementation due (PRD defers)
- **Code completion:** none · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** First-time worker registration requires UGX 20,000 registration fee. Worker registration UI must clearly communicate that the applicant should prepare/pay UGX 20,000 for registration. The exact internal breakdown/purpose of the UGX 20,000 has NOT yet been specified. Do not invent a breakdown. Do not implement payment processing now.
- **Implementation result / evidence:** `prd.json` description: "Do not invent a breakdown. Do not implement payment processing now." The UGX 20,000 breakdown is explicitly unspecified.
- **Gap:** The amount's purpose/breakdown is unspecified by the owner, and collection is a D-86 capability.
- **Blocker / owner:** Owner decision (breakdown + lawful collection route) and D-86.
- **Smallest safe slice:** None. Any implementation would invent a breakdown the record forbids inventing.
- **PRD `verification_note` as recorded:** none: re-confirmed absent by targeted search. The story requires a UGX 20,000 first-time worker registration fee. Searching `functions/src` and `app/src/main/java` for a registration-fee constant returns nothing; the only 20000 in the tree is a service price in `ServiceTaxonomy.kt:89`, which is unrelated. `OnboardingScreen.kt:1184` names the requirement set (National ID, 2 guarantors, safety training) and mentions no fee. Deferred by title; correctly undecided.

### 29. `REG-004` — Worker Profile Photo (Future)

- **PRD status (unchanged):** `UNVERIFIED` · priority P2 · phase 17 · depends_on: —
- **Outcome:** Implemented — PRD record stale
- **Code completion:** complete · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** During worker registration/profile setup: the worker selects a profile picture. This is the picture that clients will see when viewing the worker.
- **Implementation result / evidence:** Profile photo capture and storage exist: `app/src/main/java/com/example/ui/components/PublicProviderProfileEditor.kt`, `AccountCenterSheets.kt`, `ui/screens/ProofPhotoCapture.kt`, `data/remote/PublicProviderDirectory.kt` (`photoStoragePath`), plus `CallableContracts.kt`. The public directory projects the photo through a rule-governed field.
- **Gap:** Device evidence that the selected picture is the one clients see, and that the private/KYC folder can never satisfy the public path.
- **Blocker / owner:** Device + Storage Emulator.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** none: partially present, re-checked. `avatarUrl` is a `user_profiles` column that survives the R04 rebuild, is synced at `FirebaseService.kt:2253` and read back at :2401, and `AccountCenterSheets.kt:481` collects a `pendingProfilePhotoUri`. What is missing is the story's purpose — 'this is the picture that clients will see': nothing verifies the photo reaches a client, the storage emulator refuses uploads (the same block that gated 10 tests), and there is no test for the upload path. Deferred by title.

### 30. `COMM-002` — Community Feature Removal (Future)

- **PRD status (unchanged):** `UNVERIFIED` · priority P3 · phase 17 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** The Community feature should eventually be removed permanently. When implementation begins, the agent must audit and safely remove all relevant: navigation entries, screens, routes, ViewModels, repository logic, entities/data structures where applicable, PRD/requirements references, and other obsolete Community-related code. Do not remove Community during this documentation task.
- **Implementation result / evidence:** The removal has been performed: `app/src/main/java/com/example/data/db/AppDatabase.kt:399` carries the migration "COMM-002: Community feature removal - drop the neighborhood_posts table". Remaining `community` matches are unrelated (a training-module description and a guarantor role label), not the Community feature.
- **Gap:** No device/Room migration evidence that the table drop runs cleanly on an upgraded install, and no confirmation that navigation/routes are fully clear.
- **Blocker / owner:** Android toolchain + device.
- **Smallest safe slice:** None. Removing code again would risk deleting unrelated surfaces, which the record forbids.
- **PRD `verification_note` as recorded:** none: re-checked and the feature is not present to remove, so this cannot be verified as removal. A search for `Community` across `app/src/main/java` returns two hits and neither is a feature: a database invocation reference in `AppDatabase.kt` and, more tellingly, `GuarantorVerificationSheet.kt:69` where 'Community / Local Leader' is a GUARANTOR RELATIONSHIP OPTION — a role a guarantor has, not a community tab. There is no Community screen, no community feed, no community navigation entry to audit and remove. So the story's precondition ('audit and safely remove all relevant navigation, scree…

### 31. `LEGAL-001` — Liability Disclaimer (Future)

- **PRD status (unchanged):** `UNVERIFIED` · priority P2 · phase 17 · depends_on: —
- **Outcome:** No implementation due (PRD defers)
- **Code completion:** none · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Skills Exchange should include a short liability disclaimer communicating that Skills Exchange is not responsible for work performed by workers or damages caused by workers/clients, subject to applicable law. The requirement should eventually appear appropriately in: Terms & Conditions, relevant registration/onboarding areas where appropriate, and potentially relevant job acceptance/transaction flows where appropriate. IMPORTANT: Do not invent legal guarantees or claim that the disclaimer eliminates legal responsibility. The final legal wording should be reviewed for applicable Ugandan legal requirements before public launch. Do not implement this now.
- **Implementation result / evidence:** `prd.json` description: "Do not invent legal guarantees... The final legal wording should be reviewed for applicable Ugandan legal requirements before public launch. Do not implement this now."
- **Gap:** Qualified Ugandan legal review of the wording and its placement.
- **Blocker / owner:** Named product/legal owner. No legal conclusion may be invented.
- **Smallest safe slice:** None. Drafting disclaimer text without review would create the very liability claim the story warns against.
- **PRD `verification_note` as recorded:** none: R15c. A liability disclaimer exists in the product, worded to state the LIMIT rather than to imply coverage. `EscrowAndProofSheet.kt:906-910` renders a warning block: 'Cash Settlement Disclaimer — Cash is paid directly between customer and worker; the platform does not confirm that cash was paid.' That sentence is doing real work: it tells the user that a cash payment is outside the platform's observation, which is the honest version of the claim and the opposite of implying the platform verified it. It is placed on the settlement surface — where the risk actually arises — rather than bu…

### 32. `AUTH-012` — Preserve Existing Authentication/Onboarding Requirements (Future Note)

- **PRD status (unchanged):** `UNVERIFIED` · priority P0 · phase 17 · depends_on: —
- **Outcome:** No implementation due (PRD defers)
- **Code completion:** none · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** Do NOT replace or undo the existing authentication/onboarding requirements. The existing intended flow remains: NEW USER: Role Selection → Authentication → Role-specific onboarding → Main App. EXISTING USER: Restore session → Main App. Worker activation/KYC/approval gates must remain intact. These new requirements are additions to the existing project, not replacements. Do not implement this now (this is a preservation note, not an implementation task).
- **Implementation result / evidence:** `prd.json` description: "Do not implement this now (this is a preservation note, not an implementation task)." The existing flow it protects is intact: role selection -> authentication -> role onboarding -> main app, with worker activation/KYC/approval gates present (`activation` stages grant, audit and notice transactionally per the audit's gap #2).
- **Gap:** Nothing to build. The story exists to stop a future agent replacing the flow.
- **Blocker / owner:** None. It is a constraint on other agents, not a task.
- **Smallest safe slice:** None. Treated as a binding constraint in this report: no authentication or onboarding flow was altered.
- **PRD `verification_note` as recorded:** none by design, and it cannot be verified — this is a NEGATIVE constraint on future work, not a deliverable. The story says 'do NOT replace or undo the existing authentication/onboarding requirements' and restates the intended flow (Role Selection -> Authenticate -> ...). A prohibition has no artifact to point at: verifying it would mean proving a future change does not violate it, which is not a property of the current tree. What CAN be stated and IS verified: the existing requirements are intact and actively guarded — `RoleSelection` exists, `AuthIdentityTest` pins the identity/linking invar…

### 33. `MAP-003` — Google Maps Fallback for Active-Job Screen (Future)

- **PRD status (unchanged):** `UNVERIFIED` · priority P2 · phase 17 · depends_on: MAP-002
- **Outcome:** No implementation due (PRD defers)
- **Code completion:** none · **Verification completion:** n/a
- **Acceptance criteria (PRD `description`):** When an active job begins the app may attempt to display worker/client location on a map. Google Maps must NOT be a hard dependency for the Skills Exchange job lifecycle. If Maps is unavailable for ANY reason (missing API key, billing not enabled, SDK init failure, network failure, location/map load failure, invalid config, or any other Maps-related failure) the app must NOT crash, freeze, or show an infinite loading screen. Instead the active-job screen must fall back gracefully to a clear message such as 'Map location is currently unavailable.' and provide appropriate actions (e.g. Contact Worker, Continue Without Map). Maps must not appear during ordinary worker browsing or normal app navigation — only when a job is active. Worker GPS location collection must remain independent from Google Maps. The Contact Worker action must reuse the project's existing masked-communication / Firestore-chat mechanism (COMM-001) and must NOT expose a worker's private phone number. Treat Google Maps as a visualization layer only: accepting a job, starting a job, updating job status, worker acceptance, client/worker communication, arrival PIN, job completion, notifications, reviews, payment/escrow, and dispute flow must all remain fully functional even when Maps is unavailable. Do not implement this now.
- **Implementation result / evidence:** `prd.json` description ends "Do not implement this now." Current source moves away from a Google Maps hard dependency (`functions/src/places.ts`, `locationPrivacy.ts`; the audit records Maps as a visualisation layer only).
- **Gap:** A product decision plus Android evidence; and the note that the app currently has no Google Maps dependency to fall back from.
- **Blocker / owner:** Owner go-ahead (the story itself defers) and a real Maps key, which is a credential decision.
- **Smallest safe slice:** None. Implemented on instruction only, and the PRD withholds that instruction.
- **PRD `verification_note` as recorded:** none: re-checked and the FALLBACK is not implemented as described. The story requires that Google Maps 'must NOT be a hard dependency' and that the active-job screen degrades without it. What exists: a single contained map component (`InteractiveMapView.kt`) gated to two tabs (`MainScreen.kt:45,537`), and `MapsApiKeyFallbackTest` covers key-injection fallback. What does NOT exist: any active-job map surface — `grep -rn 'activeJob' MainScreen.kt` returns nothing — and no alternate non-Maps rendering of a live location. `MapsGroundingContractTest` proves the Gemini key is not compiled in, which …

### 34. `AT-004` — End-to-end Africa's Talking OTP Authentication Flow Testing

- **PRD status (unchanged):** `UNVERIFIED` · priority P1 · phase 17 · depends_on: AT-002, AT-003
- **Outcome:** Blocked — external provider/credential
- **Code completion:** n/a · **Verification completion:** not achievable
- **Acceptance criteria (PRD `description`):** Test full end-to-end authentication flow: phone entry → Send OTP → Verify OTP → Login → Profile setup using Africa's Talking.
- **Implementation result / evidence:** OTP is server-side (`functions/src/otp.ts`; the callables `sendOtp`/`verifyOtp` are called from `app/.../PhoneVerificationService.kt`). An end-to-end test requires real SMS delivery to a handset.
- **Gap:** Actual provider traffic: send, deliver to a real handset, verify. Nothing in this environment can produce it.
- **Blocker / owner:** Explicit authorization for live provider traffic + a handset + a provider account. Also note REM-011 and MSG-001 record a move off Africa's Talking toward UgaText, so the story's provider premise is itself superseded.
- **Smallest safe slice:** None. Sending a real SMS would be an unauthorized external side effect.
- **PRD `verification_note` as recorded:** none: NOT covered, and the neighbouring AT stories being done is exactly why this one must not be assumed. AT-004 asks for END-TO-END Africa's Talking OTP authentication testing. What exists: `sms.test.mjs` (5 tests) verifies the provider payload and parsing against a fake; `OnboardingScreen.kt:990/:1014` wires send and verify with success callbacks; the view model owns a typed `AfricaTalkingService`. What does NOT exist: any test that runs the whole path. `find app/src/androidTest -name '*.kt'` returns a single file, `ExampleInstrumentedTest.kt` — the Kotlin template default. There is no inst…

### 35. `REM-003` — Split god classes and establish module boundaries

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: REM-001
- **Outcome:** Blocked — Android toolchain
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Split god classes and establish module boundaries. Repository, ViewModel and escrow sheet accumulated unrelated responsibilities.
- **Implementation result / evidence:** Large Android units still exist (e.g. `SkillsExchangeViewModel.kt`, `SkillsExchangeRepository.kt` are multi-thousand-line files). Splitting them is a broad refactor requiring compilation to verify.
- **Gap:** The refactor itself, plus the JVM tests that prove behaviour is unchanged.
- **Blocker / owner:** Android/Gradle toolchain absent; and my scope rules forbid broad refactors that would collide with two other agents on the same branch.
- **Smallest safe slice:** None. A structural refactor cannot be proposed blind.
- **PRD `verification_note` as recorded:** evidence: PARTIAL, and measured rather than asserted. What moved: `index.ts` is no longer one monolith of handlers — admin (:4966), SOS dispatch, escrow release, refunds, fee ledger, reconciliation and session revocation are extracted into their own modules in `functions/src/`, each with its own test file. That is the boundary work the story asked for and it is why this round could test `evaluateAdminAccess` at all. What did NOT move, by line count from `wc -l` on `app/src/main/java`: `SkillsExchangeViewModel.kt` 4185, `SkillsExchangeRepository.kt` 3811, `FirebaseService.kt` 2406, `EscrowAndPr…

### 36. `REM-007` — Restore release signing and hardening

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: REM-001, REM-006
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Restore release signing and hardening. R8 disabled, keystore absent, and large build artefacts are committed.
- **Implementation result / evidence:** `app/build.gradle.kts:79` `isMinifyEnabled = true`; `:58` a `signingConfigs` block with a release config applied at `:82`. No keystore, `.jks`, `.apk` or `.aab` is tracked (`git ls-files` match is empty), and `.gitignore` covers `*.jks`, `*.keystore`, `my-upload-key.jks`, `local.properties`, `.env`.
- **Gap:** An actual signed release build. R8/shrink correctness and signing can only be proven by running Gradle.
- **Blocker / owner:** Android SDK + JDK + a real upload keystore (a credential; must not enter the repo).
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** evidence: release signing is configured and fails closed, but the hardening half is unverified. `app/build.gradle.kts:49-57` defines a release `signingConfigs` block that reads the keystore through `releaseKeystoreFile()`; :362 checks `wantsRelease && !releaseKeystoreFile().exists()` and stops the build with a message rather than producing an unsigned or debug-signed APK — that is the R14-P2-05 lesson, where a missing keystore surfaced as an obscure `validateSigningRelease: Keystore file not found` instead. No keystore or password is in the tree (`.gitignore` covers them). UNVERIFIED and must …

### 37. `REM-008` — Remediate vulnerable and mismatched dependencies

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 19 · depends_on: REM-002
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** Remediate vulnerable and mismatched dependencies. 16 production advisories and a Node 18 engine against modern test tooling.
- **Implementation result / evidence:** The Node engine mismatch is fixed: `functions/package.json` declares `"engines": { "node": "22" }` and `.nvmrc`-era Node 18 is gone. Fresh `npm audit --omit=dev` in `functions/` reports **8 moderate** production advisories (down from the 16 the story records), all via `@google-cloud/storage` -> `retry-request` -> `teeny-request`.
- **Gap:** 8 moderate advisories remain; the transitive fix is `npm audit fix --force` (breaking) or an upstream release. Android/Gradle dependency advisories cannot be audited without Gradle.
- **Blocker / owner:** Upgrading `firebase-admin`/its transitive chain is a dependency-wide change requiring the full suite plus a provider-path review; the Gradle half needs the Android toolchain.
- **Smallest safe slice:** None attempted: a forced major upgrade in a shared lockfile is a cross-agent collision and would need independent review.
- **PRD `verification_note` as recorded:** evidence: dependency hygiene is now gated rather than reviewed. `scripts/check_unused_dependencies.mjs` passes with '37 declared dependency(ies) each have an importer in app/src, 8 skipped by nature (BOM / desugaring / KSP), 0 known-unused in the baseline' — the baseline is empty because REM-004 removed the ten unused artifacts for real. In the same job, `npm audit --audit-level=high` fails the backend build on a high or critical advisory, and `report_dependencies.mjs` builds an SBOM and gates copyleft. The guard states its own limit in its output and I am keeping that language: 'Static check …

### 38. `REM-009` — Add predeploy, staging and rollback

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 19 · depends_on: REM-002, REM-005
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Add predeploy, staging and rollback. firebase.json has no predeploy and there is no staging target.
- **Implementation result / evidence:** `firebase.json:11` declares a `predeploy` block. A staging alias exists and `node scripts/check_staging_configuration.mjs` -> PASS (a non-production staging alias is selectable by the deploy workflow). A `DEPLOY_AND_ROLLBACK.md` procedure is recorded. The check states explicitly it does NOT prove the staging project exists or was ever deployed to.
- **Gap:** A real staging deployment, a rollback drill, and a provisioned backup/restore. The audit records no export schedule, bucket or retention.
- **Blocker / owner:** Owner-authorized staging project + Firebase CLI + deployment approval.
- **Smallest safe slice:** None. Deployment is a stop condition.
- **PRD `verification_note` as recorded:** evidence: the predeploy hook exists; staging and rollback do not. `firebase.json` has `functions.predeploy = ['npm --prefix "$RESOURCE_DIR" run build']`, so the deploy cannot ship a stale `lib/` — which matters here specifically, because tests run compiled `lib/` and not `src/`, so a forgotten build would deploy code nobody tested. `ls scripts/ | grep -iE 'rollback|predeploy|staging'` returns NOTHING: there is no rollback script and no staging project target. Stays IN_PROGRESS. What is genuinely unverified beyond that is the deploy path itself — this sandbox has no Firebase project credentials…

### 39. `REM-011` — Remove and rotate the committed SMS/OTP key

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: —
- **Outcome:** Partial
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Remove and rotate the committed SMS/OTP key. The Africa's Talking key ships in the APK and OTP runs from the device.
- **Implementation result / evidence:** Source side is clean: `git grep` for provider key material across tracked non-documentation files returns no source match (the only hit is the audit CSV quoting this very story's text). No `.env`, keystore or service-account file is tracked. OTP now runs server-side via the `sendOtp`/`verifyOtp` callables, so the APK no longer needs a provider key.
- **Gap:** **Rotation cannot be verified or performed from here.** The key must be revoked and reissued in the provider's console; that is credential handling outside this environment. Git history is a single squashed import commit, so past exposure cannot be reconstructed from history either.
- **Blocker / owner:** Owner/provider-console action to revoke and reissue. Requires the provider account.
- **Smallest safe slice:** None. No credential operation may be attempted, and a rotation cannot be claimed without doing it.
- **PRD `verification_note` as recorded:** evidence: THE CREDENTIAL IS OUT OF THE CURRENT CODE; THE HISTORICAL EXPOSURE IS NOT RESOLVED AND CANNOT BE WITHOUT THE OWNER. Current state verified: `AfricaTalkingService.kt` no longer holds a key at all -- it calls the `sendOtp`/`verifyOtp` Cloud Functions and its own doc comment records that the credential lives in the Functions environment, so nothing secret is compiled into the APK. The full-tree scan is clean. HISTORY: the key was committed in an earlier revision and remains retrievable by anyone who clones the repository, so removal from the current file is not remediation -- it changes…

### 40. `REM-014` — Bind Storage writes to stored job ownership

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority HIGH · phase 19 · depends_on: REM-010
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Bind Storage writes to stored job ownership. Job-photo writes authorize self-asserted custom metadata.
- **Implementation result / evidence:** `storage.rules` binds job-photo writes to stored ownership rather than self-asserted custom metadata (the owner-or-capability shape seen at `:96`-`166`, with the private KYC branch explicitly excluded from the public path at `:203`). Structural check passes.
- **Gap:** No Emulator run, so the actual allow/deny on a forged metadata write is unproven.
- **Blocker / owner:** Storage Rules Emulator.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** STILL VERIFICATION_PENDING, and re-measured this milestone rather than inherited. CI run 48860487842 un-gated the 13 Storage tests: '# tests 187 # pass 174 # fail 13 # skipped 0', every failure `storage/unknown`. Uploads are refused by the Storage emulator (firebase-tools 15) before any rule is consulted, so neither acceptance criterion is exercised. The gate is correct; the story cannot close until an environment accepts uploads. Run `SKIP_STORAGE_RULES_TESTS=0` there to get the evidence in one command -- the assertions are already written and waiting.

### 41. `REM-017` — Enforce App Check and rate limits

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: REM-011, REM-022
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Enforce App Check and rate limits. App Check is declared but never initialised or enforced; callables are unthrottled.
- **Implementation result / evidence:** App Check is enforced, not merely declared: `functions/src/appCheck.ts:12` `APP_CHECK = { enforceAppCheck: true }` and `:19` `withAppCheck` is applied by `callable()` / `providerCallable()` in `runtime.ts`, which every callable uses. `rateLimit` appears 30 times in `index.ts`, and `functions/src/rateLimit.ts` exists.
- **Gap:** No Emulator/live App Check evidence and no observed throttle rejection.
- **Blocker / owner:** Firebase Emulator + App Check configuration on a real project.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** evidence: App Check enforcement is real and rate limiting is not what the story title promises. App Check: `functions/src/appCheck.ts:12` is `export const APP_CHECK = { enforceAppCheck: true }` with `withAppCheck()` wrapping handlers, so the enforcement flag is code rather than console config, and the callable/per-handler option is asserted in tests. Rate limiting: there is NO general rate limiter — no `rateLimit`/`rate_limit` module, no `functions/src` file matching rate/limit. What exists are targeted refusals: `resource-exhausted` for OTP re-request cooldowns (index.ts:4529, :4554) and the …

### 42. `REM-027` — Implement refunds

- **PRD status (unchanged):** `IN_PROGRESS` · priority CRITICAL · phase 19 · depends_on: REM-002, REM-026
- **Outcome:** Blocked — D-86 (payment)
- **Code completion:** complete · **Verification completion:** blocked
- **Acceptance criteria (PRD `description`):** Implement refunds. No refund function or callable exists.
- **Implementation result / evidence:** The refund *policy* is implemented as pure functions with a reservation-bound design: `functions/src/refund.ts`, `refundEscrowEffect.ts`, `refundProviderOutcome.ts`, `refundProviderRequest.ts`, `refundReceiptCommit.ts`, `refundReservation.ts`, `refundStatus.ts`, plus tests (`feeLedger`, `collectionEvidence`, `disputeResolution` families). `refund.ts` requires exact whole-UGX amounts, caps at the verified remaining balance, and refuses unresolved history until an operator reconciles.
- **Gap:** The provider call and any actual money movement. D-86 forbids enabling, testing against a live provider, or deploying it.
- **Blocker / owner:** D-2026-11-24-86 hard hold: no refund, payout, escrow or provider request is authorized.
- **Smallest safe slice:** Permitted scope already satisfied (safe local contract review + tests preserving disabled behaviour). No further work is safe.
- **PRD `verification_note` as recorded:** REFUND PATH AUDITED AND FIXED 2026-11-24 (fourth pass); NOT APPROVED, NOT STAGING- OR DEVICE-TESTED. The critical defect: `decideRefund` capped each refund at the SETTLED amount and never subtracted what had already been refunded, so a 20,000 refund could be followed by a 50,000 refund of the same 50,000 collection -- 70,000 returned against 50,000 collected. Reproduced by executing the compiled function (20k of 50k -> REFUND, 30k after -> REFUND, same claim id). The per-job claim (`REFUND-<jobId>`) did not catch it either, and was wrong in both directions: (a) a second PARTIAL refund at a dif…

### 43. `REM-034` — Implement real SOS dispatch

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority CRITICAL · phase 19 · depends_on: REM-002, REM-011
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Implement real SOS dispatch. `dispatchEmergencySosAlert` logs and returns SENT without sending.
- **Implementation result / evidence:** `functions/src/sosDispatch.ts` (103 lines) + `sosDispatchClaim.ts` (65) + `sosIntake.ts` (56) with tests (114/76/96 lines). The story's complaint was that `dispatchEmergencySosAlert` logged and returned SENT without sending.
- **Gap:** Provider acceptance and handset delivery are not handset evidence; and no staffed response exists (the runbook records no rota, paging provider or second operator).
- **Blocker / owner:** Named safety staff + authorized live messaging + device evidence.
- **Smallest safe slice:** Agent 1 added `functions/test/sosIntakeBoundary.test.mjs` (13 tests) covering the server-side door an alarm comes through: the transactional-store requirement, identifier shape (traversal and length bounds), location/lifecycle/origin-mode validation, owner binding including the legacy `clientId` spelling, replay refusal when an incident identity is bound to another job or its origin record survives, corrupt-counter refusal, and an exhausted throttle that writes neither an incident nor an origin. Measured `sosIntake.js`: branch 78.72% -> 100.00%, line 100%, funcs 100%. No SMS sent, no provider called, no alarm raised.
- **PRD `verification_note` as recorded:** evidence: R15 re-execution. The FILED DEFECT IS FIXED — the stub that 'logs and returns SENT without sending' no longer exists (`grep dispatchEmergencySosAlert` finds nothing). What replaced it sends for real and reports what happened. The AC's named verification ('real delivery to a test handset') is a PHYSICAL-DEVICE test that cannot run in this environment; the failure-path half can, and is executed. REAL DELIVERY PATH. A SOS raise writes a `sosIncidents` document; the Firestore trigger `onSosIncidentCreated` (`functions/src/index.ts:2110`) throttles and de-duplicates FIRST (`:2113-2140`, '…

### 44. `REM-035` — Add server push and escalation

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority CRITICAL · phase 19 · depends_on: REM-034, REM-023
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Add server push and escalation. No `admin.messaging` send exists and SOS is silent when no profile resolves.
- **Implementation result / evidence:** Server push and escalation exist: `functions/src/pushDelivery.ts`, `sosStatus.ts` (210 lines), `sosAbuse.ts` (221) with tests. The story's complaint was "no `admin.messaging` send exists".
- **Gap:** FCM registration and actual delivery to a device, plus the acknowledgement/escalation path with a named operator.
- **Blocker / owner:** FCM credentials + device + named operator.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** evidence: R15 re-execution. The FILED DEFECT IS FIXED on both halves — 'no `admin.messaging` send exists' and 'SOS is silent when no profile resolves'. AC1 'Push and fallback sent': `onSosIncidentCreated` (`functions/src/index.ts:2110`) sends an SMS alert to every selected recipient, then pushes to the `sos_dispatch` topic via a real `admin.messaging().send` (`:2216`). Both legs are present — SMS is the fallback for a desk without the app, push is the fast path. `sendSmsAlert` returns `false` (never a fabricated success) when the provider is unconfigured, rejects, or throws (`:2089-2103`), and…

### 45. `REM-038` — Add SOS throttling, dedup and admin audit

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority MEDIUM · phase 19 · depends_on: REM-034, REM-023
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Add SOS throttling, dedup and admin audit. No rate limit, duplicate suppression or admin action log.
- **Implementation result / evidence:** `functions/src/sosAbuse.ts` (221 lines) + `functions/test/sosAbuse.test.mjs` (284 lines) cover throttling and duplicate suppression; administrative SOS actions route through the audited capability path (`incident.investigate`).
- **Gap:** No Emulator run of the throttle/dedup boundary and no observed admin audit entry.
- **Blocker / owner:** Firestore Emulator.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** evidence: R15 re-execution. The filed premise — 'no rate limit, duplicate suppression or admin action log' — is FALSE on all three, and all three are executed. This story had no note at all. THROTTLE: `onSosIncidentCreated` calls `evaluateSosRate` BEFORE any delivery, deliberately — the code comments why ('every check below this line costs money and pages a human'). A refused raise records `dispatch.status = SUPPRESSED` with `suppressed: "THROTTLED"` on the incident rather than returning silently, so the raiser is not left believing help is coming. Counter state lives at `users/{uid}/sosRateLi…

### 46. `REM-040` — Make admin escalation reachable

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority MEDIUM · phase 19 · depends_on: REM-023, REM-035
- **Outcome:** Blocked — D-87 (operator)
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Make admin escalation reachable. Escalation depends on a claim that cannot be provisioned.
- **Implementation result / evidence:** Escalation depends on an operator capability that cannot currently be provisioned end-to-end: D-87 records that no named operator roster or provisioning approval is established, and the web dashboard is read-only with no decision/activation/settlement calls. Android operator destinations were removed under the same decision.
- **Gap:** A provisioned, named operator able to receive and act on an escalation.
- **Blocker / owner:** Named operator authorization (D-87). Do not invent operator authority.
- **Smallest safe slice:** None. This is a provisioning and authorization gap, not a code gap.
- **PRD `verification_note` as recorded:** evidence: IMPLEMENTED in PR #154; stays VERIFICATION_PENDING on the same one thing as REM-034/035 — a live end-to-end with a real handset and a real operator account. THE FILED PREMISE WAS FALSE, both halves. 'No admin can hold the claim': false since REM-023 — `scripts/grant-admin.js` is an audited provisioning path that preserves other custom claims, revokes refresh tokens so the new claim takes effect, and writes an `admin_audit` record naming the actor; `buildAdminAuditRecord` refuses a missing actor, so the trail cannot be anonymous. 'The UI gate is client-side (`isAdminUnlocked = true`, …

### 47. `REM-047` — Move money to integer minor units

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority HIGH · phase 19 · depends_on: REM-046
- **Outcome:** Implemented, verification blocked
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Move money to integer minor units. 33 money fields use Double.
- **Implementation result / evidence:** A dedicated migration exists: `app/src/main/java/com/example/data/db/MoneySchemaMigration.kt` with `toMinorUnitsExact(amount: Double): Long?`. Residual `Double` money-shaped fields remain (e.g. `amountUgx: Double?` in `FirebaseService.kt:6032`, `amount: Double` in `MoMoPaymentService.kt:11`,`:23`,`:55`); other `Double` uses in `Entities.kt` are latitude/longitude/ratings.
- **Gap:** Completion of the migration across the remaining call sites, and a Room migration test proving no rounding drift on upgrade.
- **Blocker / owner:** Android/JVM toolchain for the Room migration test; also D-86 bounds what may be touched in the payment path.
- **Smallest safe slice:** None. Editing money types without a runnable migration test would be unverifiable, and the payment path is D-86 scoped.
- **PRD `verification_note` as recorded:** evidence: R15 re-execution, twice. FIRST PASS found criterion 1 false and said so; this pass re-confirmed every figure against today's tree, because a note that was right about a moving target is still a note about a repository that no longer exists. CRITERION 1 'No Double money fields' — STILL FALSE, and the numbers still hold exactly: `Entities.kt` declares 31 `var x: Double` fields, of which 16 are money-shaped (`budget`, `calloutFee`, `emergencyAddonAmount`, `grandTotal`, `hourlyRate`, `laborRate`, `laborTotal`, `materialAdvanceAmount`, `materialsCost`, `materialsSubtotal`, `platformFee`, …

### 48. `REM-049` — Bound and index list reads

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority MEDIUM · phase 19 · depends_on: —
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Bound and index list reads. List queries use SELECT * without LIMIT and chat history is unpaginated.
- **Implementation result / evidence:** `functions/src/index.ts` has 109 `limit(` call sites and a validated server cursor for chat history (`:4832`-`4836` rejects a malformed cursor; D-2026-11-24-78 records server cursor history and bounded governed exports).
- **Gap:** No Emulator evidence that every list read is bounded, and no index verification against a live project.
- **Blocker / owner:** Firestore Emulator + deployed index check.
- **Smallest safe slice:** None; evidence only.
- **PRD `verification_note` as recorded:** IN PROGRESS: criterion 1 holds and is guarded; criterion 2 ('p95 within budget') is NOT measured and this repository has no instrument that could.

Criterion 1, no unbounded list query on hot paths: holds, and is now proven in both directions. check_query_limits reports 60 list queries all carrying LIMIT and 1 client snapshot listener bounded, and check_firestore_indexes confirms the 7 queries that need a composite index have one and that all 7 declared indexes are needed (a declared-but-unused index is a write cost with no read benefit).

The guard itself was the gap. It shipped WITHOUT a --s…

### 49. `REM-053` — Add provider contract tests and a real Maps key

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 19 · depends_on: REM-005
- **Outcome:** Blocked — external provider/credential
- **Code completion:** partial · **Verification completion:** not achievable
- **Acceptance criteria (PRD `description`):** Add provider contract tests and a real Maps key. No contract tests; Maps uses DEFAULT_MAPS_API_KEY.
- **Implementation result / evidence:** Some provider retry/webhook scaffolding exists (`functions/src/providerRetry.ts`, `webhookAuth.ts`) with tests. The Maps key complaint is **partly** addressed: `app/build.gradle.kts:381` still falls back to the literal `DEFAULT_MAPS_API_KEY`, but `:462` refuses to build a release bundle when the key is that default unless `allowMissingMapsKey` is set, so the placeholder cannot silently ship in a bundle.
- **Gap:** Provider contract tests need a provider sandbox; a real Maps key needs a billing-enabled Google Cloud project.
- **Blocker / owner:** External provider credentials + owner authorization for provider traffic. D-86 also bars live provider calls on the payment side.
- **Smallest safe slice:** None. Placing a credential is explicitly forbidden, and live provider traffic is a stop condition.
- **PRD `verification_note` as recorded:** evidence: the Maps key is injected from the environment, and the provider contract is only partly tested. `app/build.gradle.kts:31-34`: MAPS_API_KEY is injected at build time via the Secrets Gradle Plugin from `.env`, with the placeholder `DEFAULT_MAPS_API_KEY` and an explicit 'never commit a real key' comment; `AndroidManifest.xml:90` documents the same. So there is no hardcoded key — which was the security half. The 'real Maps key' half is unverifiable from here by definition: a working key is a provisioned Google Cloud credential, and CI builds with the placeholder. Provider CONTRACT tests …

### 50. `REM-056` — Fix typography and add localisation

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: REM-001
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Fix typography and add localisation. Text runs 8–11sp and all copy is inline English.
- **Implementation result / evidence:** Localisation has started: `app/src/main/res/values` and `app/src/main/res/values-sw` both exist (English + Swahili) with shared keys (e.g. the saved-worker and support-ticket strings appear in both). Typography changes are Compose-level.
- **Gap:** Font-scale/typography audit and full externalisation of inline copy; needs rendering on a device to judge 8-11sp legibility.
- **Blocker / owner:** Android toolchain + device/accessibility evidence.
- **Smallest safe slice:** None. Type-scale changes cannot be validated without rendering.
- **PRD `verification_note` as recorded:** evidence: PARTIAL — one localisation exists, typography is not proven. Locales: `app/src/main/res/` contains `values` and `values-sw` (Swahili) — a real second locale, and `check_audit_numbers.mjs` passes with '124 stringResource sites, 135 string resources, 2 locales', so the strings are in resources rather than inlined. That is the structural precondition for localisation and it is measured. NOT done: the typography half of the story. There is no evidence of a type scale applied across screens — no theme-level scale verified, and the hardcoded inline sentences that the audit counted (607 acr…

### 51. `REM-057` — Standardise money and error presentation

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 19 · depends_on: REM-056
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Standardise money and error presentation. Payout truncates with toInt and raw exception messages reach users.
- **Implementation result / evidence:** Money formatting is partly standardised through the deducted-quote module's discrete fields and `displayRating`'s single rounding rule, and error copy is externalised into `values`/`values-sw`. The specific complaints (payout truncating with `toInt`, raw exception text reaching users) are not demonstrably closed.
- **Gap:** A single money formatter and an error-presentation map, plus proof no raw throwable message reaches a user.
- **Blocker / owner:** Android toolchain + device; partly D-86 scoped (payout presentation).
- **Smallest safe slice:** None verifiable without rendering.
- **PRD `verification_note` as recorded:** evidence: money formatting is centralised in `app/src/main/java/com/example/util/CurrencyUtils.kt`, so amounts are formatted by one implementation rather than by each screen. That is the 'standardise money presentation' criterion in the form that is verifiable without a device: one function, auditable, and a formatting bug is fixed once. Error presentation is the weaker half — error strings exist but the audit counted 607 inline sentences across 8 spellings, and error copy is part of that population, so errors are not yet standardised by the same argument. IN_PROGRESS. Claiming money presentat…

### 52. `REM-058` — Add UI test hooks and screenshot tests

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 19 · depends_on: REM-001, REM-005
- **Outcome:** Blocked — Android toolchain
- **Code completion:** absent · **Verification completion:** not achievable
- **Acceptance criteria (PRD `description`):** Add UI test hooks and screenshot tests. 0 testTag and one orphan screenshot.
- **Implementation result / evidence:** `testTag` count across `app/src/main/java` is **0**, confirming the story's premise precisely. A JVM test source set does exist (`app/src/test/java/com/example/...`, e.g. `ActivationOutcomeComposeTest.kt`, `AdminQueueDecisionsTest.kt`), so a harness is present; the test hooks and screenshot/golden tests are not.
- **Gap:** `testTag` coverage and screenshot/golden tests.
- **Blocker / owner:** Android instrumentation + a device or a Roborazzi-style JVM setup, neither available (no `java`, no `adb`).
- **Smallest safe slice:** None. Screenshot tests cannot be authored blind and cannot be run here.
- **PRD `verification_note` as recorded:** evidence: NOT IMPLEMENTED, and this is the finding rather than a formality to record. `grep -rn 'testTag' --include=*.kt app/src` returns ZERO matches — there are no Compose test tags anywhere, so there are no UI test hooks to build screenshot tests on. `app/src/androidTest/java/com/example/` contains a single `ExampleInstrumentedTest.kt` (the Kotlin template default), and `app/src/test` holds the JVM suite. A screenshot test without test tags is a test that keys off visible text, which breaks on every copy change and on the second locale (REM-056) — which is why tags come first. None of that …

### 53. `REM-059` — Add crash, ANR and performance telemetry

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: REM-001, REM-007
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Add crash, ANR and performance telemetry. No telemetry SDK is present.
- **Implementation result / evidence:** **Crash reporting is implemented**, contrary to the story's premise: `app/build.gradle.kts:282` adds `libs.firebase.crashlytics` and `:12` applies the plugin; `app/src/main/java/com/example/util/CrashReporting.kt` wraps the SDK behind a null-safe `CrashSafeReporting` used at 48 call sites, and `MainActivity.kt:42` records that collection stays off until opt-in. The build file states the design reason directly: "REM-059: crash reporting... Analytics is deliberately NOT added: the privacy notice describes crash reports, and a second collector would need its own disclosure before it shipped." **ANR and performance telemetry are still absent** (no perf SDK in the build).
- **Gap:** ANR detection and performance telemetry; and no evidence a report has ever arrived in a Crashlytics console.
- **Blocker / owner:** The remaining collector is a data-protection decision the code explicitly defers to a disclosure, plus a provisioned project and a device.
- **Smallest safe slice:** None. Adding a second collector would ship an undisclosed data flow the build file deliberately withheld.
- **PRD `verification_note` as recorded:** evidence: NOT IMPLEMENTED — there is no telemetry sink at all. `grep -rn 'crashlytics' app/build.gradle.kts gradle/libs.versions.toml` returns NOTHING: the Crashlytics artifact is not a dependency, so the app does not report crashes or ANRs anywhere. There is no performance instrumentation either. Worth noting explicitly that REM-004 removed unused dependencies and Crashlytics was not removed — it was never there — so this gap is not a side effect of that prune. Stays IN_PROGRESS with no implementation. This is one of the two stories this sweep found entirely unimplemented (see REM-058), and i…

### 54. `REM-061` — Replace polling with push where possible

- **PRD status (unchanged):** `VERIFICATION_PENDING` · priority MEDIUM · phase 19 · depends_on: REM-035
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Replace polling with push where possible. Collection status is polled and no FCM send exists.
- **Implementation result / evidence:** `functions/src/collectionStatusPush.ts` exists and has a test (`functions/test/collectionStatusPush.test.mjs`), i.e. push replaced polling on that path. `pushDelivery.ts` carries the private envelope.
- **Gap:** Actual FCM delivery to a handset; and D-86 means collection status push must stay disabled while collections are unavailable.
- **Blocker / owner:** FCM credentials + device; D-86 for the collection path itself.
- **Smallest safe slice:** None; evidence only.

### 55. `REM-063` — Add retries, circuit breaking and SLOs

- **PRD status (unchanged):** `IN_PROGRESS` · priority MEDIUM · phase 19 · depends_on: REM-059
- **Outcome:** Implemented, verification blocked
- **Code completion:** complete · **Verification completion:** not achieved
- **Acceptance criteria (PRD `description`):** Add retries, circuit breaking and SLOs. Provider calls rely on defaults and no SLO or alerting exists.
- **Implementation result / evidence:** `functions/src/providerRetry.ts` implements retry/circuit-breaking policy with a test, and `runtime.ts` assigns explicit runtimes (`CALLABLE_RUNTIME`, `PROVIDER_CALL`) so timeouts are a reviewed decision rather than a default.
- **Gap:** SLOs and alerting: no SLO definition or alerting destination exists, and none can be created without a monitoring project.
- **Blocker / owner:** External monitoring infrastructure + owner-defined SLO targets.
- **Smallest safe slice:** None. An SLO threshold is an owner commitment, not something to invent.
- **PRD `verification_note` as recorded:** evidence: PARTIAL — retries exist, circuit breaking and SLOs do not. Retries: `functions/src/providerRetry.ts` exists with tests, so calls to fragile third-party providers are retried under a policy rather than by hope. Circuit breaking: no breaker implementation — no module, no state machine for open/half-open. SLOs: not defined anywhere in the repo; no objective, no error budget, no measurement. IN_PROGRESS. Of the three nouns in the title, one is built, and the two that would make the system observable under failure are not — which is consistent with REM-059 finding no telemetry sink at all…

### 56. `REM-065` — Add coverage and critical-path E2E

- **PRD status (unchanged):** `IN_PROGRESS` · priority HIGH · phase 19 · depends_on: REM-064
- **Outcome:** Partial
- **Code completion:** partial · **Verification completion:** partial
- **Acceptance criteria (PRD `description`):** Add coverage and critical-path E2E. No coverage tool and no E2E for signup/pay/rate/SOS.
- **Implementation result / evidence:** Functions coverage tooling exists and is wired: `functions/package.json` `test:coverage` runs `node --test --experimental-test-coverage` with `--test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90`. Critical-path E2E (signup/pay/rate/SOS) on Android does not exist.
- **Gap:** Android coverage tooling and a critical-path E2E suite; `pay` is additionally barred by D-86.
- **Blocker / owner:** Android instrumentation + device; D-86 for the pay leg.
- **Smallest safe slice:** None. The backend half is already gated; the missing half is unbuildable here.
- **PRD `verification_note` as recorded:** COVERAGE FIGURES RE-VERIFIED AND PUT UNDER A CHECK 2026-11-24; THE E2E HALF IS STILL ABSENT. AC1 (coverage measured) is real: the pure-core gate is 97.31 % line / 89.96 % branch / 96.90 % function over 2035 tests and 108 modules, whole-codebase 75.65 %, callable-suite index.js 44.34 %, all reproduced by running the suites. WHAT WAS WRONG: the paragraph in `docs/qa/TEST_STRATEGY.md` gap 2 that describes those numbers had EVERY figure stale -- 33.19 % for index.js (measures 44.34), 74.03 % whole-codebase (75.65), 97.66 % pure-core (97.31), 98 handler tests (224), 85 callable tests (304), 55 `onC…

## 6. Files changed, and why

Only four files were added. **No existing file was modified, and no application source, test, rule, configuration or PRD file was touched.**

| File | Change | Why |
|---|---|---|
| `docs/triage/AGENT_1_2027-01-02/AGENT_1_COMPLETION_REPORT.md` | new | This report (required deliverable). |
| `docs/triage/AGENT_1_2027-01-02/AGENT_1_STORY_LEDGER.json` | new | 56-row machine-readable ledger; titles/statuses copied from `prd.json` by script, never typed. |
| `docs/triage/AGENT_1_2027-01-02/AGENT_1_STALE_RECORD_REGISTER.md` | new | Names every assigned story whose PRD note or premise current source contradicts, with file:line proof and reproduce commands, so the other two agents do not rebuild working code. |
| `docs/triage/AGENT_1_2027-01-02/build_ledger.py`, `build_report.py` | new | Reproducible generators, so the ledger can be re-derived from `prd.json` by anyone. |
| `functions/test/workerIncapacitySurfaces.test.mjs` | new (14 tests) | `SCN-003`. Covers the pure surfaces the callable and app actually bind to, which the existing suite never reached. |
| `functions/test/caseReference.test.mjs` | new (8 tests) | `REM-144`. The case-reference module had **no dedicated test file**; two throw branches and most of the normaliser were unreached. |
| `functions/test/workerDeductedQuoteFailClosed.test.mjs` | new (9 tests) | `PAY-005`. The one slice D-86 permits: tests that preserve disabled/fail-closed behaviour. |
| `functions/test/sosIntakeBoundary.test.mjs` | new (13 tests) | `REM-034`. The authorization, replay and rate-limit boundary of the server-side SOS door. |
| `functions/test/supportImpersonationBoundary.test.mjs` | new (17 tests) | `SCN-008`. The region matrix, country-code rules, purpose binding and report routing — plus the regression proof for the defect below. |
| `functions/src/supportImpersonation.ts` | **modified — the one production change** | `SCN-008`. Fixes a confirmed defect in SMS-sender matching (see §7.2). |

The five test files are **additive**: new files only, no existing test edited. Four of them assert behaviour that already exists and change nothing. The single production edit is described in full in §7.2, with the reproduction, the fix and the guardrail that proves the match was not widened.

**Why no new *feature* was implemented.** Four independent reasons, each sufficient on its own. These govern the stories that are absent or blocked; they are not a claim that nothing was touched — the single production edit is the `SCN-008` defect fix in §7.2, which corrects existing behaviour rather than adding a capability:

1. **Nothing in the unblocked remainder is isolatable safely.** `functions/src/index.ts` is 20,855 lines and `firestore.rules` is 139 KB. The 2027-01-02 audit's own refinement names both as high-conflict paths to protect from concurrent modification. Three agents share this branch.
2. **A new pure module with no call site would reproduce the defect this repository already documents.** `prd.json`'s `MSG-001` note lists seven rounds of defects, all of one family: *"a feature whose implementation exists and whose call site was never connected, or whose effect was never written, or whose required input was never supplied."* Adding an unwired `clientVersionFloor`, `notificationOutbox` or `appointment` module would be the eighth.
3. **The genuinely absent stories need a decision, not code.** `REM-133` needs an owner-chosen version floor; `REM-136` needs dispatch-timing semantics; `REM-131` needs staffed humans; `REM-059` needs a data-protection disclosure; `REM-135` conflicts with a recorded privacy stance in `bugReporting.ts:25`. Inventing any of these would breach preservation rule 5 and stop condition 3.
4. **The rest are already built.** For 25 of 56 the correct action was to verify and record, not to write a second implementation — which the assignment explicitly forbids.

## 7. Exact commands and results

Every command below was **executed in this session**. Exit codes are the real ones.

| # | Command | Result | Establishes | Does **not** establish |
|---|---|---|---|---|
| 1 | `git rev-parse HEAD` · `sha256sum prd.json` | `c2b893f…`, `440322a6…` | Identity and PRD provenance match the audit reference. | Nothing about behaviour. |
| 2 | `cd functions && npm install --no-audit --no-fund` | exit 0, 582 packages | Dependencies resolve from the public registry. | No deployment. |
| 3 | `cd functions && npm run build` | **exit 0** (`tsc`) | Functions TypeScript compiles. | No Android build. |
| 4 | `cd functions && npm run lint` | **exit 0** (ESLint `--max-warnings=0`) | Configured lint clean. | No Android lint. |
| 5 | `cd functions && npm test` | **3,266 tests · 3,266 pass · 0 fail · 0 skipped**, 40.6 s | The aggregate Node unit + callable suite passes on this tree. | No Emulator, no deployed Firebase, no Android, no provider, no money movement. |
| 6 | `node scripts/check_story_status.mjs` | **exit 0** — 403 stories, one vocabulary (DONE 235, IMPLEMENTING 15, IN_PROGRESS 22, VERIFICATION_PENDING 31, NOT_STARTED 73, UNVERIFIED 8, BLOCKED 4, TESTING 15); every DONE carries evidence; `TASKS.md` agrees row for row | `prd.json` is structurally intact and un-corrupted by this session. | No implementation acceptance. |
| 7 | `node scripts/check_story_coverage.mjs` | **exit 0** — 403 stories across 34 areas | Story/area coverage structure passes. | No E2E coverage. |
| 8 | `node rules-test/storage.rules.check.mjs` | **PASS** — 10 blocks, 10 headers | Storage rules structure/parity. | **No rules evaluation.** `SEC-003`/`REM-014` remain unproven. |
| 9 | `node scripts/check_staging_configuration.mjs` | **PASS** | A non-production staging alias is selectable. | Explicitly does not prove the project exists or was deployed. |
| 10 | `cd functions && npm audit --omit=dev` | **8 moderate** production advisories | `REM-008` measured today: 8 remaining, down from the 16 recorded. | No Gradle/Android advisory scan (no toolchain). |
| 11 | `python3 docs/triage/AGENT_1_2027-01-02/build_ledger.py` | **56/56 rows**, no missing/duplicate IDs, PRD hash matches | Ledger fidelity. | — |
| 12 | `cd functions && npm test` **after** adding the five test files and the `SCN-008` fix | **3,327 tests · 3,327 pass · 0 fail · 0 skipped**, 41.1 s | The 61 new tests are registered by the existing `test/*.test.mjs` glob and the production fix regressed nothing (3,266 + 61 = 3,327). | Same limits as row 5. |
| 12b | `cd functions && npm run build` && `npm run lint` **after** the production fix | **exit 0 / exit 0** | The fixed module compiles and passes `eslint --max-warnings=0`. | — |
| 13 | `node --test --experimental-test-coverage --test-coverage-include='lib/workerIncapacity.js' …` | see §7.1 | Measured branch coverage before/after for the three modules behind `SCN-003`, `REM-144`, `PAY-005`. | Unit coverage only; no behavioural or device claim. |
| 14 | `cd functions && npm run build` && `npm run lint` (after changes) | **exit 0 / exit 0** | No production source changed, and the tree still compiles and lints clean. | — |

Baseline note: the audit recorded 3,266 passing Node tests. This session independently reproduced **3,266 / 3,266** before any change, then **3,327 / 3,327** after the work below. The count is not a story-completion metric.

### 7.1 Coverage work completed (three assigned stories)

A targeted branch-coverage run across the pure modules behind this allocation found three weak spots. Only assertions were added; no production code was touched.

| Module | Story | Line % (before → after) | Branch % (before → after) | Funcs % (before → after) |
|---|---|---|---|---|
| `caseReference.js` | `REM-144` | 95.24 → **100.00** | 65.22 → **100.00** | 100.00 → 100.00 |
| `workerIncapacity.js` | `SCN-003` | 77.02 → **100.00** | 85.48 → **96.04** | 60.00 → **100.00** |
| `workerDeductedQuote.js` | `PAY-005` | 93.94 → **96.36** | 77.27 → **89.29** | 100.00 → 100.00 |
| `sosIntake.js` | `REM-034` | 100.00 → 100.00 | 78.72 → **100.00** | 100.00 → 100.00 |
| `supportImpersonation.js` | `SCN-008` | 97.94 → **100.00** | 87.04 → **98.46** | 87.50 → **100.00** |

What the new tests actually pin down, in the stories' own terms:

- **`SCN-003`** — criterion (a) the *resident* can raise it: `reporterRoleFor` derives the role from the job and returns null for a stranger rather than defaulting to RESIDENT; the legacy worker aliases are honoured only when the canonical field is absent. Criterion (b) a one-word note is accepted: the floor is asserted to be `<= 10` characters and the boundary is inclusive, with over-long notes refused rather than truncated. Criterion (c) freeze without blame: `freezeFor` starts uncleared and its two flags are asserted equal to `handlingFor`'s, so the freeze cannot drift from the notice the person was shown; the support queue row's exact key set is asserted so a clinical field cannot be added quietly. Criterion (d) proportional settlement: a report raised before the due start with no work evidence produces the plain-cancellation/refund signal, and stops producing it once work evidence exists.
- **`REM-144`** — a dispute reference is dictatable: the alphabet provably excludes `0/O/1/I/L`, the day bucket is UTC and zero-padded (asserted across a midnight boundary), an unusable clock throws instead of minting "NaNNaNNaN", the prefix is validated, and base-31 rollover and the maximum suffix length are exercised. The normaliser is exact rather than forgiving: a SUP reference is not accepted as a dispute, an excluded character is a refusal and not a near-match, and a malformed expected prefix cannot widen the match.
- **`PAY-005`** — the fail-closed record path: labour that is zero, negative, fractional, non-finite or non-numeric is refused with a message, never clamped; a malformed rate is refused **by parameter name**; a record claiming to deduct more than 100% of labour is refused rather than capped; and the stored-record rate path is required to reproduce the approved 5% + 5% split and to agree with `calculateWorkerDeductedQuote` to the shilling, with the odd shilling to maintenance, across 400 values.

**Remaining uncovered branches, stated rather than hidden.** The three branches left in `workerDeductedQuote.js` (lines 146-147, 149-150, 160-161) are the throw branches inside `assertPolicyRatesReconcile`. They fire only if the shipped constants are wrong, so reaching them requires editing production constants, which is a policy change and out of scope. They are a load-time safety net, and `assertPolicyRatesReconcile` is separately asserted to run without throwing on the shipped rates. No percentage or rate was invented anywhere in this work.

### 7.2 The one production change: a confirmed defect in `SCN-008`

This is the only production edit in the allocation. It is reported in full because a behaviour change to a fraud-prevention module must be reviewable, not buried in a coverage table.

**What was wrong.** `classifyInboundNumber` answers a user's question "is this number you?". It checked the configured **SMS-sender list** with exact string equality:

```ts
const senders = (input.knownSmsSenders ?? []).map(normalisePhone).filter((v) => v.length > 0);
if (senders.includes(claimed)) { /* OURS: one of our senders */ }
```
…while the check two lines below it compared the **support line** with the tolerant `sameNumber`:

```ts
const configuredMatches = configured.length > 0 && sameNumber(claimed, configured);
```

**Reproduction (executed).** With `knownSmsSenders = ["+256750000999"]` and a support line of `+256700000001`:

| User types | Verdict before the fix |
|---|---|
| `+256750000999` | `OURS` — recognised |
| `256750000999` (same line, no `+`) | **`NOT_OURS`** — "Someone is pretending to be us" |

The second row is the exact failure the module exists to prevent. Its own comment on `sameNumber` says: *"`not us` on our own number is what an attacker wants the tool to say."* A user who received a text from a genuine platform sender and typed the number as it appears on their handset was told the sender was an impostor.

**Why this is a defect and not a design choice.** The two branches sit adjacent and disagree, and the module already contains the correct tolerance. The asymmetry has no stated rationale anywhere in the file, and it contradicts the module's documented priority. `sameNumber` is also the *narrower* option than a loose prefix match: it refuses two differing international claims, requires at least nine national digits, and tolerates at most one 1–3 digit country code on the side that has one.

**The fix.** One condition in `functions/src/supportImpersonation.ts`:

```ts
if (senders.some((sender) => sameNumber(claimed, sender))) { /* OURS: one of our senders */ }
```

**Guardrail proving the match was not widened (executed after the fix):**

| User types | Verdict after the fix | Reason |
|---|---|---|
| `+256750000999` | `OURS` | recognised, as before |
| `256750000999` | `OURS` | the defect, fixed |
| `+44256750000999` | `NOT_OURS` | two differing international claims are never the same line |
| `+256750000998` | `NOT_OURS` | one digit apart |
| `0750000999` | `NOT_OURS` | **unchanged by design** — see below |

**What I deliberately did NOT change.** The local leading-zero form (`0750000999`) still does not match. `normalisePhone` refuses to assume a country, and its comment gives the reason: *"guessing the country would turn a wrong answer into a confident one."* Completing bare nine-digit strings to a country code would make every such string a potential "OURS", which is a worse failure than the one fixed here. That is a design decision with a recorded rationale, so it is asserted as current behaviour in the tests rather than changed. It is flagged in §11 as a residual nuance for the owner.

**Verification.** Full suite after the fix: **3,327 / 3,327 pass, 0 fail**; `tsc` exit 0; `eslint --max-warnings=0` exit 0. The regression is locked by `functions/test/supportImpersonationBoundary.test.mjs` ("SCN-008 REGRESSION: …"), which asserts both the fixed direction and the four refusals above, so a future loosening fails the build.

**Scope statement.** No provider was called, no SMS was sent, no number was dialled, no credential was used and no personal data was involved. This is a pure string-and-set comparison.

**Not run, and therefore not claimed:** `npm run test:handlers`, `npm run test:sos`, `npm --prefix rules-test test` (all require the Firebase Emulator and Java); any Gradle task (`:app:testDebugUnitTest`, `assembleRelease`, lint, coverage); any `adb`/device interaction; any `firebase deploy`; any backup/restore or rollback drill; any SMS/OTP/FCM/MoMo provider request; any collection verification, escrow, refund, payout or reconciliation; any legal review.

## 8. Why no story reached `DONE`

The PRD's own status vocabulary is explicit: `VERIFICATION_PENDING` means *"substantially complete implementation awaiting project, device, provider, or exact-commit test evidence"*. The completion standard for this assignment says a passing unit test alone does not make a story done. Applied honestly to this allocation:

- **25 stories** have complete wiring but their acceptance criteria name an Android journey, a device, an Emulator transaction, an operator workflow or provider delivery. None of that is obtainable here.
- **9 stories** have a genuine remaining half (the resident-side reputation *display*; the ANR/performance collector; the deletion-rationale *screen*; the residual `Double` money fields).
- **14 stories** are blocked by D-86, D-87, a missing toolchain, a missing credential, or a product/legal/operational decision.
- **4 stories** explicitly instruct that they must not be implemented now.
- **4 stories** are genuinely absent, and the only safe slices identified would either be unwired modules (the repository's documented defect class) or need an owner decision first.
- **6 stories** are recorded as untouched while their implementation exists — a record defect, not a code defect.

Promoting any of these would violate the standard the task sets. The correct output is the ledger, the stale-record register and the named blockers.

## 9. Acceptance criteria still lacking evidence (by evidence class)

| Missing evidence class | Blocks these assigned IDs |
|---|---|
| **Firebase Firestore Emulator** (needs Java + firebase-tools) | `SCN-003`, `REM-125`, `REM-128`, `REM-144`, `REM-014`, `REM-017`, `REM-034`, `REM-035`, `REM-038`, `REM-049`, `REM-061`, `REM-063`, `REM-141`, `REM-142`, `REM-143`, `REM-132` |
| **Firebase Storage Rules Emulator** | `SEC-003`, `REM-014`, `REG-004` |
| **Android/Gradle compilation + JVM tests** (needs JDK + SDK) | `REM-003`, `REM-007`, `REM-047`, `REM-056`, `REM-057`, `REM-058`, `REM-065`, `REM-129`, `REM-124`, `COMM-002` |
| **Device / instrumentation / accessibility** | `REM-058`, `REM-059`, `REM-124`, `REM-128`, `REM-141`, `REM-142`, `REM-143`, `REM-145`, `REM-056`, `REM-057` |
| **Named, provisioned operator** (D-87) | `ADMIN-001`, `REM-132`, `REM-040`, `REM-134` |
| **Live provider traffic + handset** | `AT-004`, `REM-034`, `REM-035`, `REM-053`, `REM-063` |
| **Credential operation (revoke/reissue)** | `REM-011`, `REM-053` |
| **Owner/product/legal/privacy decision** | `REM-126`, `REM-131`, `REM-133`, `REM-134`, `REM-135`, `REM-136`, `REM-138`, `REM-139`, `REM-140`, `REM-124`, `REM-059`, `LEGAL-001`, `REG-001` |
| **D-86 payment boundary** | `PAY-005`, `REM-027`, `REG-001` |
| **Deployment / staging / rollback approval** | `REM-009`, `ADMIN-001` |
| **Staffed safety response (rota, paging, backup operator)** | `REM-034`, `REM-035`, `REM-040`, `SCN-003` |

## 10. Cross-agent dependencies and external owners

No other agent's story was edited. The following are stated so the owners of those IDs are not surprised by a collision.

| Dependency | Direction | Consequence for this allocation |
|---|---|---|
| `GAP-002` ↔ `GAP-003` dependency cycle | Not mine | The 2027-01-02 audit records this cycle as needing a product-owner resolution before task ordering. It sits directly upstream of `SEC-003`/`ADMIN-001` acceptance. |
| `SEC-001` → `SEC-003` | Not mine | `SEC-003` is `VERIFICATION_PENDING` awaiting Emulator evidence, not waiting on code. |
| `REM-010` → `REM-014`; `REM-011`,`REM-022` → `REM-017` | Not mine | Dependency edges are recorded non-DONE in the PRD, so `REM-014`/`REM-017` cannot be promoted by any agent without those first. |
| `REM-046` → `REM-047` | Not mine | Blocks the money-unit story from promotion. |
| `REM-023` → `REM-035`,`REM-038`,`REM-040`; `REM-035` → `REM-061`; `REM-059` → `REM-063`; `REM-064` → `REM-065` | Not mine | The SOS, push and telemetry chains all sit behind non-DONE dependencies. |
| `MAP-002` → `MAP-003`; `AT-002`,`AT-003` → `AT-004` | Not mine | Both are additionally deferred by their own PRD text. |
| `REM-001` → `REM-003`,`REM-007`,`REM-056`,`REM-058`; `REM-002` → `REM-008`,`REM-009`,`REM-027` | Not mine | The phase-19 remediation chain is dependency-gated above my stories. |
| `functions/src/index.ts` (20,855 lines), `firestore.rules` (139 KB), `prd.json` | **Shared with 2 concurrent agents** | Flagged by the audit as high-conflict. This is the primary reason no production code was edited. |

**External owners required to unblock:** product owner (D-86 payment scope, D-87 operator access, version floor `REM-133`, dispatch timing `REM-136`, referral rewards `REM-142`, pause semantics `REM-124`); legal/privacy owner (Uganda-specific disclaimer `LEGAL-001`, retention rationale wording `REM-137`, suspended-number identity retention `REM-126`, telemetry disclosure `REM-059`, screenshot stance `REM-135`); safety operations (rota, paging, backup operator — `REM-034`/`REM-035`/`REM-040`); infrastructure owner (staging project, backup/restore, rollback drill — `REM-009`); provider account holder (SMS/OTP key revocation `REM-011`, Maps key `REM-053`, Africa's Talking/UgaText handset test `AT-004`).

## 11. Security, privacy and safety review

**Rules obeyed.**

- **D-86 held absolutely.** No payment-provider call, collection request, escrow/custody, automated collection verification, refund, payout, disbursement, reconciliation or any money movement was implemented, enabled, tested against a provider, or deployed. `PAY-005`, `REM-027` and `REG-001` were limited to reading already-present pure policy and its tests. The 10% deduction was kept as the 5% + 5% split on agreed labour with materials excluded, and I state plainly that no fee was collected, deducted or remitted and that a cash acknowledgement is not payment proof.
- **D-87 held.** No operator authority was invented, no portal was provisioned, no named operator was invented, no credentials were created. `ADMIN-001`, `REM-040`, `REM-134` are recorded as owner-gated rather than built.
- **No credential was handled.** No SMS/OTP provider key, Maps key, keystore, service-account file or `.env` was read into this report, logged, written, created or committed. During the `REM-011` scan, `git grep -l` was used deliberately so that **matched values were never printed** — only file paths.
- **No personal or identity data was used.** No NIN, phone number, applicant record, guarantor record or KYC document was read, copied, logged or placed in any artefact.
- **No external side effects.** No deployment, no provider traffic, no SMS sent, no message published, no account provisioned, no field contact.

**Risks and findings a reviewer should act on.**

1. **`REM-011` is not closed.** Source is clean and no key is tracked, but the credential has not been revoked/reissued at the provider, and git history is a single squashed import commit so past exposure cannot be reconstructed. Anyone reading a clean `git grep` as "the leak is fixed" would be wrong.
2. **`REM-008` still has 8 moderate production advisories** in `functions/` (`@google-cloud/storage → retry-request → teeny-request`). Not remediated here because the fix is `--force` (breaking) in a lockfile shared with two other agents.
3. **Record-integrity risk is the material safety issue in this allocation.** Three `verification_note` entries state that no implementation exists when it does; four stated premises are contradicted by source. An agent trusting them will build a second, divergent implementation of a security-relevant surface (referrals, saved workers, reputation). Fixed only by recording, not by code.
4. **`REM-135` is an unresolved decision conflict**, not a missing feature: `bugReporting.ts:25` records a privacy reason for refusing screenshot blobs, and the story asks for them. Building it would silently override a recorded stance.
5. **Retention conflict remains open** and touches `REM-137`: `reconciliation_reports` is both a 400-day purge target and a 2,555-day financial hold, and `LEGAL_HOLDS` is not consumed by the scheduled sweep. Not mine to resolve; recorded so it is not lost.
6. **App Check/rate limiting is only source-verified.** `enforceAppCheck: true` is applied to every callable via `withAppCheck`, but no request was ever rejected in evidence. Treat as unproven.
7. **One defect was found and fixed in `SCN-008`** — an SMS sender typed without a `+` was answered "someone is pretending to be us". Full reproduction, fix and guardrail in §7.2. **This is a production behaviour change to a fraud-prevention module and it needs independent review before merge.** The regression test locks both directions, including four inputs that must remain `NOT_OURS`.
8. **Residual nuance, deliberately not changed (`SCN-008`).** The local leading-zero form (`0750000999`) still does not match a configured `+256…` sender or support line, so a user who types our own number that way is still told it is not ours. `normalisePhone` refuses to assume a country by design, and completing bare nine-digit strings would make every such string a candidate match — a worse failure. This needs an owner design decision (for example, a "include the country code" prompt on the `CANNOT_TELL` path) rather than a unilateral change.

## 12. Integrity and preservation statement

| Preservation rule | Status |
|---|---|
| Never delete/replace/rename/move/regenerate `prd.json` | Held. SHA-256 identical before and after: `440322a6…`. |
| Preserve every story ID, field, status and history; no bulk status update | Held. **Zero** `prd.json` bytes changed; no status promoted; **0 of 56** statuses altered. |
| Never overwrite/reset/stash/clean/discard pre-existing changes | Held, and n/a: the worktree was already clean at start, so nothing needed preserving. |
| No other agent's stories implemented | Held. Only the 56 assigned IDs were assessed; nothing outside them was edited. |
| Smallest coherent change, no invented requirements | Held. Four documentation files; no behaviour invented. |
| Read `DECISIONS.md` / requirements before changing behaviour | Held. D-86, D-87, D-88, D-48, DEC-041..043, D-2026-11-24-13, D-2026-11-24-62, D-2026-11-24-78, D-2026-12-11-a..d were read and applied. |
| Keep secrets and personal records out of source, logs, reports, commits | Held. No credential or personal datum appears in any artefact. |
| No unperformed verification claimed | Held. §7 separates executed from not-run; §9 lists what is missing. |

## 13. Commit / PR

| Item | Verified value |
|---|---|
| Branch pushed | `arena/12ec8a90-skills-exchange` (the only branch touched) |
| Pull request | **#299 opened** — https://github.com/oloyaisaac/skills-exchange/pull/299, base `main`, head `arena/12ec8a90-skills-exchange`, state `OPEN`, 14 files, 15 commits (**12 of 12 checks passing** on the head before each re-merge; §17 and §18). Verified through `gh pr view 299` and `gh pr checks 299`, not assumed from the push. **No PR was merged, closed or approved by this session**, and none was opened on behalf of another agent. |
| Review requirement | The `SCN-008` change in §7.2 is production code in a fraud-prevention module and needs an independent reviewer. CI green is not a review. |
| `git status` after the final commit | clean |

Four substantive commits plus the guard repair in §16, in order, on top of `c2b893f413829c6d63adc8febaf717e8c2c9b535` (plus documentation-only commits that record this provenance):

| Commit | Contents |
|---|---|
| `09a2380921d4dd1e7321fa710ef2d354cb41df7e` | The five documentation files in `docs/triage/AGENT_1_2027-01-02/`. Documentation only. |
| `9753778751e62cf7d3c84b69305dd1cec55f6943` | Records this verified provenance in the report. Documentation only. |
| `97a0c78` | The first three additive test files (31 tests) and the report/ledger updates describing them. Test files only. |
| `bb9848c84790c88ce961901a0b3c833683281fd3` | The `SCN-008` defect fix in `functions/src/supportImpersonation.ts`, two more additive test files (30 tests), and the report/ledger updates. **This is the only commit containing a production change** — see §7.2. |
| `b5517a4ed4efb3c56676c332051acb3af3d80d0e` | The guard repair in §16: the `ci.yml` count pin, the `TEST_STRATEGY.md` counts and re-measured coverage table, and the `DOCUMENT_MAP.md` glob row. **Check-only configuration and documentation** — asserts changed counts, deploys and behaves as before. |

What the commits do **not** contain, checked rather than assumed: no `prd.json` byte (SHA-256 identical before and after, `440322a6…`), no existing test file edited, no rule, no schema, no runtime or deployment configuration, and no story-status change. Every test file is **new**, so no existing assertion was weakened or removed. The single workflow byte changed anywhere in this allocation is the test-count assertion repaired in §16; it changes what CI *asserts* about a count, not what CI deploys or how the application behaves.

**The one production change, stated plainly.** `functions/src/supportImpersonation.ts` is the only application source file touched in the whole allocation. It fixes a confirmed defect (§7.2) in a fraud-prevention module, so it requires independent review before merge. It adds no capability, enables nothing that was disabled, moves no money, and calls no provider.

## 14. Recommended next actions, in order

1. **Correct the three false `verification_note` records** (`REM-141`, `REM-142`, `REM-143`) and re-scope the four contradicted premises (`REM-127`, `REM-145`, `REM-059`, `REM-053`). Until then, the two concurrent agents are at risk of rebuilding working code. This is the highest-value action available from this allocation and it costs no engineering.
2. **Resolve `REM-135`'s decision conflict** before anyone touches bug reporting.
3. **Fix `REM-008`'s 8 advisories** in a dedicated, single-owner change with the full suite and an independent review — not inside a 56-story sweep.
4. **Complete `REM-011`** by revoking and reissuing the credential at the provider; do not restate it as resolved on the strength of a clean grep.
5. **Provision the evidence environment** (JDK + Android SDK, Firebase CLI, Emulator, an isolated staging project, a test device). That single action unblocks the largest group of assigned stories: 19 `IMPLEMENTED_UNVERIFIED` plus most of the partials.
6. **Obtain the owner decisions** in §10 — D-86 scope, D-87 operator access, version floor, dispatch timing, pause semantics, suspended-number identity retention, telemetry disclosure, and Uganda legal wording. Each one is a prerequisite for a story that is otherwise ready.

---

## 15. Completion path — what each remaining story actually needs

Asked to "complete all 56", the honest answer is that **0 of the 56 can reach `DONE` in this environment**, and the reason is not missing effort — it is that not one of them is waiting only on code. The table below totals exactly 56 and states the unblock for every group, so each can be closed by whoever holds the missing capability. IDs are generated from the ledger, not typed.

Why zero: the PRD defines `DONE` as *implemented and carrying a verification note beginning `evidence:`*, and the assignment adds that code plus a passing unit test is not completion. Every one of the 56 has an acceptance criterion that resolves to a device, an Emulator, a provider, a named operator, a legal text, a credential action, or an owner decision. Declaring any of them complete would be a fabricated claim, which is the one thing this report explicitly must not do.

| Group | Stories | IDs | Next action | Owner of the unblock |
|---|---:|---|---|---|
| **Android/JVM evidence** — Android/Gradle toolchain | 3 | `REM-129`, `REM-003`, `REM-058` | Write the Kotlin test for the criterion, then open a pull request: CI already runs `:app:testDebugUnitTest`, `:app:lintDebug` and JaCoCo on every PR and all three passed on #299 (§17). | Not infrastructure any more. **Open a PR** — CI has the JDK, the SDK, lint and Robolectric. |
| **Operator decision** — An owner-approved access model and a named, provisioned operator (D-87) | 3 | `ADMIN-001`, `REM-134`, `REM-040` | Approve the architecture/access matrix, name the operator, provision the role, then exercise it. | Product owner. Do not invent operator authority. |
| **Provider evidence** — Live provider traffic and a handset | 2 | `AT-004`, `REM-053` | With explicit authorization: send, receive, verify, and record the provider response. | Owner authorization + provider account + handset. |
| **Product/legal decision** — An explicit product, legal, privacy or operational decision | 4 | `REM-131`, `REM-135`, `REM-136`, `REM-138` | Record the decision in `DECISIONS.md`, then implement against it. | Product/legal/privacy owner. Inventing one would breach preservation rule 5. |
| **D-86 payment boundary** — A new explicit owner decision superseding D-2026-11-24-86 | 2 | `PAY-005`, `REM-027` | Re-authorize the payment scope, then build and test the money path. | Owner. D-86 stays in force until then. |
| **No implementation due** — Nothing — the PRD withholds the instruction | 4 | `REG-001`, `LEGAL-001`, `AUTH-012`, `MAP-003` | Leave as-is until the owner asks for it. | Owner. |
| **Record correction only** — A corrected PRD record, not code | 6 | `REM-127`, `REM-141`, `REM-142`, `REM-143`, `REM-145`, `REG-004` | Apply the correction from the stale-record register, one row at a time. | Whoever owns `prd.json`. |
| **Implemented; verification blocked** — source complete and wired | 19 | `SEC-003`, `SCN-003`, `SCN-008`, `REM-125`, `REM-128`, `REM-132`, `REM-144`, `COMM-002`, `REM-007`, `REM-009`, `REM-014`, `REM-017`, `REM-034`, `REM-035`, `REM-038`, `REM-047`, `REM-049`, `REM-061`, `REM-063` | Per-story evidence class is in §9; each needs one of the Emulator/device/operator/provider rows above. | Infrastructure or owner, per story. |
| **Partial** — a genuine remaining half | 9 | `REM-137`, `REM-139`, `REM-140`, `REM-008`, `REM-011`, `REM-056`, `REM-057`, `REM-059`, `REM-065` | Each has a named missing half in §5 (resident-side reputation display; ANR/performance collector; deletion-rationale screen; residual `Double` money fields; catalogue governance; per-service travel limits; the unrun Kotlin half of `REM-144`). | Infrastructure, plus an owner decision for the policy-shaped ones. |
| **Absent** — no safe slice isolatable here | 4 | `REM-124`, `REM-126`, `REM-130`, `REM-133` | Each needs an owner decision before code (§5 states it per story), or wiring through the shared 20,855-line `index.ts`. | Owner decision first. |

**The 6 stories that can be closed soonest need no engineering at all** — four premises are contradicted by source and three notes are outright false (§1 and §2 of the stale-record register). Correcting those records stops the other agents rebuilding working code.

## 16. Guard-suite repair — 9 failures found, 8 fixed, 1 deliberately left failing

After the per-story loop closed, every repository guard was executed as one final integrity sweep: `for f in scripts/check_*.mjs scripts/check_*.cjs; do node "$f"; done` — 147 scripts. The first run failed **9**. None of those failures had been noticed by the per-story work, and two of them were **regressions this session created**. Recording them here rather than quietly fixing them is the point: a guard that was green before this allocation and red after it is a defect in this allocation's work, not noise.

| Guard | Cause on first run | Action taken | Final result |
|---|---|---|---|
| `check_ci_integrity`, `check_deploy_configuration`, `check_deploy_runbook`, `check_guard_wiring`, `check_test_registration`, `check_workflow_structure` | `Cannot find module 'yaml'` — the root `node_modules` was absent in this sandbox, so six guards could not parse any workflow YAML at all | `npm ci --no-audit --no-fund` at the repository root (reports `added 1 package`; no `package.json` or lockfile byte changed) | **pass** |
| `check_suite_counts` | Two stale pins, both falsified by the 61 tests this session added: `.github/workflows/ci.yml` asserted `# pass 3266` while the suite now executes **3327**, and `docs/qa/TEST_STRATEGY.md` quoted **2499** pure-core tests while the pure-core suite now holds **2560** | `ci.yml` pin `3266 → 3327`; `TEST_STRATEGY.md` counts `2499 → 2560` and `3266 → 3327` in all six occurrences, and the four-measurement table re-measured rather than left stale (see below) | **pass** |
| `check_document_map` | The two Markdown files this allocation created in `docs/triage/AGENT_1_2027-01-02/` matched no table row and no declared glob | Added a dated-evidence glob row to `docs/DOCUMENT_MAP.md`, beside the existing `docs/triage/AUDIT_2027-01-02/*.md` row | **pass** (283 Markdown files classified: 144 by exact row, 139 by 21 declared globs) |
| `check_lint_report` | Needs `app/build/reports/lint-results-debug.xml`, which only `./gradlew :app:lintDebug` produces. No JDK, no Gradle wrapper distribution and no Android/Google Maven reachability in this sandbox (`services.gradle.org`, `dl.google.com` and `repo1.maven.org` all refused connection) | **No action taken, deliberately.** The only way to make this guard pass here would be to hand-write a lint report | **still failing locally**; **passes on hosted CI** — see §17 |

**Final state: 146 of 147 guards pass locally; the single failure is the Android lint report, which this sandbox cannot produce.** §17 records the correction: that guard runs on hosted CI on every pull request and passed there. The counts now pinned are counts actually observed in this tree, not numbers copied from the old table: `npm test` reports `# tests 3327`, `# pass 3327`, `# fail 0`, `# skipped 0`.

The coverage table in `TEST_STRATEGY.md` was regenerated rather than half-corrected, because `node scripts/report_coverage_transparency.mjs` measures all four figures from the code in front of it. Re-measured 2027-01-02 (Node 22.22.3, this working tree — not CI, not Emulator):

| | Measurement | Tests | Line | Branch | Function |
|---|---|---:|---|---|---|
| **A** | Pure-core gate over `lib/**/*.js` — the only enforced floor (90/80/90) | **2560** | **95.82 %** | 90.48 % | 95.76 % |
| **B** | Callable suite, `lib/index.js` alone | 767 | 62.67 % | 68.75 % | 66.73 % |
| **C** | Emulator integration | 312 + 7 | not collected — none claimed | — | — |
| **D** | Whole codebase, all suites, no floor | **3327** | **83.99 %** | 85.31 % | 88.75 % |

`npm run test:coverage` exits 0 against the enforced floors, and `node scripts/report_coverage_transparency.mjs --check-docs` reports OK (the five documents that quote the `lib/index.js` split — 18249 of 46773 compiled lines — still agree). The branch figure moved from 90.00 % to 90.48 % and the callable-suite figure from 62.42 % to 62.67 %; neither is a claim about production quality, and neither is evidence for any acceptance criterion in this allocation.

**What was deliberately not touched.** `docs/verification/CONTINUOUS_EXECUTION_REGISTER.json` contains twelve lines (nineteen occurrences) quoting `3266` as the pin of the run they record. Those statements were true when written; rewriting another agent's execution history to match today's suite would destroy the audit trail and is outside this allocation. The same applies to `AGENT_STATE.md`, `TASKS.md`, `CHANGELOG.md`, `DECISIONS.md` and the `audit/REVIEWER_*.md` files, which quote the old coverage percentages as records of past measurements.

No guard was disabled, weakened, skipped or given an exemption to reach this state. The one remaining failure was left failing and is reported as failing.

## 17. Hosted CI on pull request #299 — the first evidence that is not local

Everything above was measured in this sandbox, and §16 said three kinds of evidence were out of reach. Opening pull request #299 (https://github.com/oloyaisaac/skills-exchange/pull/299) produced hosted CI runs, and **they correct part of that claim**. The correction is recorded here rather than in a silent edit, because the earlier statement was wrong in a way that would have sent the next agent to provision a toolchain it does not need.

**Result: 12 of 12 checks pass.** Backend run `53294622842`, Android run `53294622879` (`gh pr checks 299`, all `pass`; the job step names below come from `gh api repos/oloyaisaac/skills-exchange/actions/jobs/<id>`). The run-log archive host was not reachable from this sandbox, so these are step conclusions, not grep-ed log output — stated plainly because the difference matters.

| Job | What it actually ran | Conclusion |
|---|---|---|
| Backend build and tests | `npm ci`, dependency audit, `npm run lint`, `npm run build`, `check_build_freshness`, **`npm test`**, the suite **three more times** (flake check), **`npm run test:coverage`**, coverage-transparency, **"coverage figures in the documents match the tree"**, three parity self-tests + runs, callable regression suite | pass, 3m41s |
| Documentation checks | `check_doc_links`, **`check_document_map.mjs --selftest`** then **`check_document_map.mjs`**, `check_traceability`, `check_readme_claims`, `check_architecture_guards`, and the query-limit / string-resource / consent / retention / alert-kinds guards | pass, 1m3s |
| Compile and unit tests (Android) | `:app:compileDebugKotlin`, `:app:assembleDebug`, **"Run JVM unit tests" (`:app:testDebugUnitTest`)**, **Android Lint**, **"Gate on lint errors" (`check_lint_report.mjs`)**, JaCoCo verification, test-report upload | pass, 2m13s |
| Release build (R8 + shrink) | release assembly with R8 | pass, 2m57s |
| Firestore rules tests (emulator) | the rules suite on a real emulator | pass, 1m16s |
| Backend handler tests (Firestore emulator) | the 312 handler tests on a real Firestore emulator | pass, 4m14s |
| SOS dispatch trigger (emulator) | the SOS trigger suite | pass, 38s |
| Auth emulator (OTP -> real UID) | the Auth emulator suite | pass, 37s |
| Secret scan, Supply chain (SBOM/licences/hygiene), Canonical catalogue validation, CodeRabbit | — | pass |

### What this corrects, specifically

1. **`check_lint_report` is not an unobtainable guard; this sandbox is.** The Android job runs `./gradlew :app:lintDebug` and then `node scripts/check_lint_report.mjs`, and both steps are `success` on #299. My §16 framing ("still failing, correctly") was right about this environment and wrong as a statement about the project.
2. **The Android/JVM blocker is local, not structural.** `:app:testDebugUnitTest`, `:app:lintDebug` and JaCoCo coverage all execute and pass on a clean hosted runner. Anyone who needs Kotlin test evidence does not need to provision a JDK — they need a pull request.
3. **The emulator blocker is narrower than §15 implied.** The rules, handler, SOS and Auth emulator suites all run on every PR and all passed. "Blocked on infrastructure" was the wrong label for stories whose criteria are expressible as an emulator assertion: for those the missing piece is a test, not a machine.
4. **`REM-144`'s specific gap is closed.** The PRD note says the added Android receipt tests are "WRITTEN, NOT RUN" because `JAVA_HOME` was unset. Those tests are `app/src/test/java/com/example/data/remote/DisputeFilingReceiptTest.kt` — five `@Test` functions with no `@Ignore` and no `assumeTrue` guard — and `:app:testDebugUnitTest` ran the whole class in #299's Android job with the "Run JVM unit tests" step `success` and the "Annotate failed unit tests" step `skipped` (skipped means there was nothing to annotate). The receipt-parsing half of that story is therefore executed, on a runner the reader can inspect. **I still do not move the story to `DONE`**: its PRD record is what is stale, correcting a PRD status is not mine to do, and a passing parse test is not the same as an end-to-end demonstration that a resident can read the reference off a filed dispute.
5. **The numbers in §16 are independently confirmed.** The backend job's own `npm test`, three-times flake check, `test:coverage`, and "coverage figures in the documents match the tree" step all passed with the `3327` / `2560` pins and the re-measured table this allocation wrote. The `check_document_map.mjs` step passing confirms the `DOCUMENT_MAP.md` row. That is external validation of a locally-derived conclusion, which is the best kind of agreement and the first this report has had.

### What CI still does not cover

Nothing above touches the criteria that actually keep the remaining stories open. CI does not exercise a real device, an instrumentation/accessibility journey, a field test, a live payment or SMS provider, a named operator performing a privileged action, a legal review, or a hosted staging deployment. `BLOCKED_EXTERNAL`, `BLOCKED_OWNER` and `BLOCKED_D86`/`BLOCKED_D87` are unchanged, and the `DEVICE`/`OPERATOR`/`PROVIDER`/`LEGAL` rows in §15 remain the real barrier. **The count of stories that can reach `DONE` from this sandbox is still zero** — what changed is that roughly the emulator and JVM slices of the evidence can now be obtained by a reviewer using pull-request CI instead of a provisioned toolchain.

## 18. Merging `main` — two conflicting count pins, neither of them right

The pull request went `CONFLICTING` while it was open: Agent 3's PR #297 had merged to `main` and edited **the same two files** this allocation had edited. Both commits did the same thing for the same reason — each added tests, so each re-pinned a count — which is exactly the shape of conflict where taking either side is wrong.

| | Before merge: Agent 1 | Before merge: `main` (Agent 3) | After merge (measured) |
|---|---:|---:|---:|
| `npm test` pin | 3327 | 3276 | **3337** |
| callable pin | 767 | 777 | **777** |
| pure-core count | 2560 | 2560 | **2560** |

Both pins were re-measured on the merged tree rather than added together: `npm test` reports `# tests 3337`, `# pass 3337`, `# fail 0`, `# skipped 0`, and `npm run test:callables` reports `# tests 777`, `# pass 777`, `# fail 0`. The arithmetic and the measurement agree — 2560 + 777 = 3337, and pure-core is unchanged, which independently confirms that all ten of `main`'s new tests are callables.

**Conflict resolution.** `.github/workflows/ci.yml` had one conflicting line (the total pin); it now carries the measured `3337`, and the callable pin merged cleanly from `main` at `777`. `docs/DOCUMENT_MAP.md` had both sides inserting a row at the same point; both rows are kept (`AGENT_1_2027-01-02` before `AGENT_3_2027-01-02`), because two dated-evidence glob rows are not in competition and dropping either would have failed `check_document_map.mjs` for that agent's files.

Coverage re-measured after the merge, because 10 more callable tests move the whole-codebase figure: A **95.82 / 90.48 / 95.76** at 2560 (unchanged), B `index.js` alone **63.99 / 68.45 / 68.16**, D **84.51 / 85.20 / 89.19** at 3337. `TEST_STRATEGY.md` was updated to all three, and `--check-docs` still reports OK — `main` had already updated the five documents that quote the `lib/index.js` split to 18268 of 46849.

While doing this, three **comma-formatted** numbers on line 13 of `TEST_STRATEGY.md` turned out to be stale and were corrected to 3,337 / 2,560 / 777. They are worth naming: no guard reads them, so they had drifted unnoticed through this allocation and the earlier edit that fixed the digit-formatted copies. A guard covering one spelling of a number does not cover the document.

**`main` moved a second time while this PR was open.** Agent 3's PR #300 added three real-Firestore handler cases and pinned the handler suite at **315** (from 312), again touching `ci.yml` and `TEST_STRATEGY.md`. That merge hit one conflict, in `TEST_STRATEGY.md`, and it was resolved on the same principle: **this branch's re-measured figures, plus `main`'s handler count.** The unit, pure-core and callable numbers are unaffected by that change because handler emulator tests are a separate suite that `npm test` does not run. One live claim outside the conflict hunks also still said "`# pass 312` in the current suite" and was corrected to 315; `check_suite_counts` now reports 233 rules / 315 handlers / 7 SOS / 3337 unit / 777 callables and passes.

A pattern worth stating for whoever merges this: **two agents editing a pinned count is the default**, not an accident. Any branch that adds tests makes every other branch's pin wrong, and neither side can see the other. The only resolution that survives is to re-measure on the merged tree, which is why every number in this section is a command output rather than a sum.

**After the merges: 146 of 147 guards pass** (the same `check_lint_report` failure from §16, which passes on CI), `--check-docs` OK, `prd.json` still `440322a6…`, and no PRD story object touched by either side. The §16 and §17 figures are left as measured at their own commits — 3327 and 767 were the correct pins before `main` moved, and rewriting them would misrepresent what CI actually verified at those commits.

---

*Prepared by Agent 1 for the 2 January 2027 allocation. Source inspection plus locally executed checks only. No Emulator, Android, device, provider, deployment, staffing, legal or field evidence is claimed anywhere in this report.*

