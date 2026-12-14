# Markdown Inventory — every tracked `.md` file

Generated 2026-12-14 against the branch head; 234 tracked files at creation, 235 once this file was added. Regenerate with the query recorded at the bottom;
this file is a snapshot of *what each document is for*, not a status board. For current status see
`prd.json`, `TASKS.md` and `docs/DOCUMENT_MAP.md`.

**Scope.** Every Markdown file git tracks: 234. Dependency READMEs (655 files: 654 under
`functions/node_modules`, 1 under `node_modules/yaml`) are third-party package documentation, are not
project documentation, and are excluded by construction — `git ls-files` cannot see them.

## Counts

| Category | Files | Needs maintenance |
|---|---|---|
| Active — authoritative | 12 | yes — must track source |
| Active — supporting | 65 | yes — when the code it describes changes |
| Historical evidence (frozen) | 153 | no — frozen at its stated commit; supersede, never rewrite |
| Derived snapshot | 3 | no — regenerated from the current tree |
| Generated | 1 | no — written by the tool that owns it |
| **Total tracked** | **234** | |

Untracked Markdown: **0**. Ignored Markdown: **655** (dependency trees only).


## Active — authoritative — 12 file(s)

| # | Path | Git | Lines | What it contains |
|---|---|---|---|---|
| 1 | `AGENTS.md` | tracked | 294 | AGENTS.md — Skills Exchange AI Agent Operating Manual — This is the permanent operating manual for every AI agent, session, or account that works on th |
| 2 | `AGENT_STATE.md` | tracked | 1746 | 2026-11-24 — PAY-005/GAP-026: the price is committed on the real path; — deployed, no rate changed, no commission setting touched, no real financial transaction execute |
| 3 | `CHANGELOG.md` | tracked | 4828 | 2026-11-24 — PAY-005/GAP-026: the price is committed on the real path, — financial transaction executed.** |
| 4 | `DECISIONS.md` | tracked | 2709 | D-2026-12-11-47 - A green emulator run counts only for the commit it t — and its rules suite is **167 tests with zero role-test identities**, against the 174 declared h |
| 5 | `IMPLEMENTATION_ROADMAP.md` | tracked | 311 | IMPLEMENTATION ROADMAP — Skills Exchange Remediation — Every consolidated finding has exactly one task: `REM-0NN` implements `MR-0NN`. This 1:1 mappin |
| 6 | `PRODUCTION_READINESS.md` | tracked | 269 | PRODUCTION READINESS — Skills Exchange — 1. **The committed code compiles** from a clean checkout on a standard CI image, proven by a fr |
| 7 | `README.md` | tracked | 170 | Skills Exchange — A hyperlocal peer-to-peer services marketplace Android app for East African urban centers (Ugan |
| 8 | `README_AI.md` | tracked | 215 | README_AI.md — Skills Exchange: AI Agent Recovery & Continuation Guide — This guide enables any authorized AI agent to recover and continue development on the **Skills  |
| 9 | `REMAINING_TASKS.md` | tracked | 924 | REMAINING TASKS — VERIFIED STATUS — progress note in this file. |
| 10 | `SECURITY.md` | tracked | 96 | Security Checklist — 7 Backend Vulnerability Patterns — A reusable checklist for auditing backend/API code against the 7 most common security holes. Fo |
| 11 | `TASKS.md` | tracked | 1367 | PAY-005 / GAP-026 — price committed on the real path (2026-11-24) — CI stopped running entirely: every job on the last runs failed in 2-3 seconds with "recent acco |
| 12 | `requirement_file.md` | tracked | 1053 | Skills Exchange — Product Requirements Document (PRD) — Skills Exchange is a hyperlocal peer-to-peer services marketplace operating in East African urb |

## Active — supporting — 65 file(s)

| # | Path | Git | Lines | What it contains |
|---|---|---|---|---|
| 1 | `docs/DOCUMENT_MAP.md` | tracked | 134 | Document Map — role, authority and owner — REM-072: this repository has several long-lived documents that once overlapped. The rule below |
| 2 | `docs/GEOGRAPHICAL_DATA_REPORT.md` | tracked | 190 | Geographical Data Report — report repeats it: village names and boundaries can change after July 2022. Anything requiring |
| 3 | `docs/GEOGRAPHICAL_INTEGRATION_REPORT.md` | tracked | 191 | Geographical Integration Report — See §7 for exactly what that means and what remains. |
| 4 | `docs/MASTER_AUDIT_TASKS_1_50.md` | tracked | 578 | MASTER AUDIT — TASKS 1–50 AND THE PRODUCT BACKLOG — working-tree work awaiting review. |
| 5 | `docs/MASTER_IMPLEMENTATION_PROMPT.md` | tracked | 945 | MASTER IMPLEMENTATION PROMPT — You are not a single engineer. Operate as a **senior multidisciplinary product team** working |
| 6 | `docs/PR183_INTEGRATION_AUDIT.md` | tracked | 540 | PR #183 Integration and Production Readiness Audit — change was made.** |
| 7 | `docs/PROGRAMME_STATUS.md` | tracked | 218 | Programme Status — This file tracks the 50 numbered work items and everything after them. It is the single place w |
| 8 | `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` | tracked | 504 | Skills Exchange — Complete Implementation Status Audit — no database migrated, nothing deployed, no transaction made, no PR created or merged. |
| 9 | `docs/SKILLS_EXCHANGE_REMAINING_WORK.md` | tracked | 322 | Skills Exchange — Remaining Work and Roadmap — Statuses use the same vocabulary as the audit. IDs reuse existing PRD story IDs where one exist |
| 10 | `docs/STAGING_DEPLOYMENT_READINESS.md` | tracked | 340 | Staging Environment and Deployment Readiness — changed, no settings touched.** |
| 11 | `docs/TOP_10_GAPS_IMPLEMENTATION_STATUS.md` | tracked | 372 | Top 10 Critical Gaps — Implementation Status — Modules that exist but are imported by nothing are recorded as **NOT INTEGRATED**, never as fix |
| 12 | `docs/TRUST_SAFETY_GAP_MATRIX.md` | tracked | 428 | Trust, Safety, Privacy and Payments — Gap Matrix — this environment. See §0 for why that limit exists and what it excludes. |
| 13 | `docs/architecture/OFFLINE_WORKER_NOTIFICATION_SYSTEM.md` | tracked | 325 | Offline Worker Notification System — Status: implemented (backend), not production-deployed. |
| 14 | `docs/architecture/UGATEXT_MESSAGING_ARCHITECTURE.md` | tracked | 464 | UgaText Messaging Architecture — Status: implemented, sandbox-tested; **not** production-deployed. |
| 15 | `docs/legal/BREACH_NOTIFICATION.md` | tracked | 164 | Personal-data breach: detection, assessment and notification — what `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` row DP-5 records.** This document closes the "n |
| 16 | `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` | tracked | 96 | Uganda Legal and Regulatory Compliance Register — This register lists the Ugandan obligations that appear to bear on a skills-marketplace app tha |
| 17 | `docs/matching-dispatch-costs.md` | tracked | 94 | Per-dispatch read and write bounds — MATCH-014. Every number below is enforced by a test in `functions/test/matchingCost.test.mjs` o |
| 18 | `docs/ops/DEPLOYMENT_CHECKLIST.md` | tracked | 215 | Deployment Checklist — Skills Exchange, first production deploy — Every step that only you can do is marked **OWNER**. Every step that can be verified from a com |
| 19 | `docs/ops/DEPLOY_AND_ROLLBACK.md` | tracked | 273 | Deploy and rollback — The review's point was that deployment was not reproducible from the repository: a stale build  |
| 20 | `docs/ops/DISPATCH_KNOBS.md` | tracked | 101 | The dispatch knobs an operator can actually turn — This is the list of environment variables that change how many people a job contacts and how mu |
| 21 | `docs/ops/MATCHING_READINESS.md` | tracked | 74 | Matching phase: what is implemented, what is tested, what is deployed — MATCH-016. The three states are kept apart because conflating them is how a project convinces i |
| 22 | `docs/ops/PRODUCTION_CONFIGURATION.md` | tracked | 157 | Production Configuration Inventory — run `48047251948`) skipped steps 6–8 because `FIREBASE_SERVICE_ACCOUNT` is absent. Every row ma |
| 23 | `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md` | tracked | 125 | Release engineering and supply chain — The review's verdict was FAIL on four counts: the repository shipped artefacts, the Android bui |
| 24 | `docs/ops/RELIABILITY_AND_PERFORMANCE.md` | tracked | 187 | Reliability, Scale and Performance — what is bounded, what is measured — This document exists because review 13 asked the right kind of question — *what happens when th |
| 25 | `docs/ops/UGATEXT_CREDENTIALS.md` | tracked | 204 | Where the UgaText credentials go — repo — and no file that should ever be created in it — that holds the real `UGATEXT_CLIENT_SECR |
| 26 | `docs/privacy/CRASH_REPORTING.md` | tracked | 141 | Proposal: what a crash report may contain — Updated 2026-11-24 (REM-059). Read this status line carefully, because two different questions  |
| 27 | `docs/privacy/DSAR.md` | tracked | 104 | Data-subject access and deletion requests — REM-044 / R09: the operating procedure for access, correction and deletion requests. |
| 28 | `docs/privacy/PROCESSORS.md` | tracked | 26 | Data processors — REM-044: the processors below receive personal data in the course of running the service. This  |
| 29 | `docs/privacy/RETENTION.md` | tracked | 123 | Retention schedule and the deletion sweep — R09-P2-04: before this round nothing purged or minimised anything. There was no TTL, no purge j |
| 30 | `docs/privacy/ROPA.md` | tracked | 78 | Record of processing (RoPA) — R09: the reviewer's evidence list asks for a data inventory — category, subject, purpose, basis |
| 31 | `docs/qa/AFRICAS_TALKING_TO_UGATEXT_MIGRATION_REPORT.md` | tracked | 270 | Africa's Talking → UgaText Migration Report — Date: **2026-11-24** |
| 32 | `docs/qa/FINAL_PRODUCTION_READINESS_REVIEW.md` | tracked | 439 | Final Production Readiness Review — Skills Exchange / UgaText SMS + OT — Every finding names a severity, a file and a line. "Fixed" means the change is in this working  |
| 33 | `docs/qa/FIRST_USER_COMPATIBILITY_REPORT.md` | tracked | 232 | FIRST USER COMPATIBILITY REPORT — communicate through the existing backend for the first real two-device test. |
| 34 | `docs/qa/FIRST_USER_READINESS_REPORT.md` | tracked | 264 | FIRST USER READINESS REPORT — devices. **Method:** source inspection only. **No device, no production write, no credential.** |
| 35 | `docs/qa/GAP5_CORRECTION_REPORT.md` | tracked | 390 | GAP5 — production defect correction programme (final report) — Correction pass resolving **D1**, **D2** and the reported **D3** from the 26-task verification |
| 36 | `docs/qa/GAP5_EMULATOR_TEST_PLAN.md` | tracked | 239 | GAP5 emulator test plan — This document is the specification an operator works from once a JDK and `firebase-tools` are |
| 37 | `docs/qa/GAP5_FINAL_VERIFICATION_REPORT.md` | tracked | 115 | GAP5 — final verification report — Independent verification and correction of GAP5 (admin audit and reconciliation), |
| 38 | `docs/qa/GAP5_INDEPENDENT_REVIEW_2.md` | tracked | 229 | GAP5 — independent verification after the D1/D2 corrections — Independent re-verification of the correction programme. Read-only: **no production changes wer |
| 39 | `docs/qa/GAP5_VERIFICATION_PROGRESS.md` | tracked | 124 | GAP5 verification — progress log — Independent verification of GAP5 (admin audit and reconciliation). Working state only; |
| 40 | `docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md` | tracked | 199 | GAP-005 — running the emulator suite on Windows — Copy-and-paste PowerShell for executing the GAP-005 emulator tests on a Windows development mac |
| 41 | `docs/qa/LAUNCH_WORK_SUMMARY.md` | tracked | 227 | Launch work — what changed, and what still blocks the deploy — Nothing in this round was committed, pushed, merged or deployed. No SMS was sent. No payment wa |
| 42 | `docs/qa/MATCHING_TEST_EVIDENCE.md` | tracked | 70 | Matching test evidence: what ran, what did not — MATCH-015. Every row below is produced by |
| 43 | `docs/qa/NOTIFICATIONS.md` | tracked | 186 | Notifications — the two halves that never met — AUDIT-R38. This document records what the notification system actually does, measured from sour |
| 44 | `docs/qa/PRODUCTION_READINESS_INVESTIGATION.md` | tracked | 568 | Skills Exchange — Production Readiness Investigation — The single most important finding is not a bug — it is a **configuration fact**: |
| 45 | `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` | tracked | 180 | Production SMS test — approval sheet — nothing will until the owner approves the four items in §2. |
| 46 | `docs/qa/RATINGS.md` | tracked | 94 | Reviews and ratings — How a rating is recorded, how it becomes a number on a card, and which parts of that chain were |
| 47 | `docs/qa/TEST_STRATEGY.md` | tracked | 240 | Test strategy and release gates — This is the test plan the reviewer asked for: what is executed, where, with which command, what |
| 48 | `docs/qa/UGATEXT_COMPLETION_REPORT.md` | tracked | 286 | UgaText SMS Integration — Completion Report — That classification is the honest one and it has not changed. The integration is implemented, u |
| 49 | `docs/qa/UPLOADS.md` | tracked | 118 | Photos and File Uploads — every path a file can take — AUDIT-R39. What the app uploads, under whose authority, and which of it can actually be reached |
| 50 | `docs/safety/SAFETY_DESK_RUNBOOK.md` | tracked | 164 | Safety desk — triage, SLA and escalation runbook — This is the operating procedure for the safety desk the code now supports. It is written from t |
| 51 | `docs/security/ADMIN_ROLE_PROVISIONING.md` | tracked | 186 | Administrator role roster and provisioning procedure — Owner of the roster: **product owner** (business justification and approving authority). |
| 52 | `docs/security/CREDENTIAL_ROTATION_REQUIRED.md` | tracked | 56 | Africa's Talking credential — rotation still required — A real Africa's Talking API key was committed to the Android client |
| 53 | `docs/security/GAP_006_AUTHORIZATION_SPEC.md` | tracked | 443 | GAP-006 — Role-based operator authorization: implementation specificat — The role system is **built, tested, and inert for every real administrator**. |
| 54 | `docs/security/SEC_010_CAPABILITY_MAPPING.md` | tracked | 148 | SEC-010 / GAP-006 — Admin read/write capability mapping — This document is the decision table for replacing the flat `isAdmin()` gate on administrative |
| 55 | `docs/security/SEC_010_MIGRATION_READINESS.md` | tracked | 152 | SEC-010 / GAP-006 — administrator migration-readiness assessment — Companion to `ADMIN_ROLE_PROVISIONING.md` (the roster, which is empty by design). This document |
| 56 | `docs/security/SEC_010_RULES_VERIFICATION.md` | tracked | 352 | SEC-010: Firestore rules least privilege by role — verification record — rules was false — see §4, which replaces it with the exact comparison that disproves it. Remain |
| 57 | `docs/traceability.md` | tracked | 160 | Requirement Traceability Matrix — REM-070: requirement IDs are assigned here so every implemented feature can be traced from the |
| 58 | `docs/ui-ux-audit/README.md` | tracked | 49 | UI/UX audit evidence — Screenshots and `uiautomator` XML captured from the **physical** Samsung SM-A025F (Device B) |
| 59 | `docs/ui-ux-audit/audit-observations.md` | tracked | 290 | UI/UX Audit Observations — against the source tree for file and line references. |
| 60 | `docs/ui-ux-audit/capture-setup/audit-guide.md` | tracked | 110 | UI/UX Screenshot Audit - Skills Exchange — mkdir D:\skills exchange\UI_UX_AUDIT |
| 61 | `docs/ui-ux-audit/capture-setup/collection-readme.md` | tracked | 39 | UI/UX Screenshot Audit Collection — This collection contains genuine screenshots captured from a physical Samsung SM-A025F device ( |
| 62 | `docs/ui-ux-audit/capture-setup/summary.md` | tracked | 94 | UI/UX Screenshot Audit - Skills Exchange — D:\skills exchange\docs\ui-ux-audit\ |
| 63 | `docs/ui-ux-audit/screenshot-index.md` | tracked | 111 | Screenshot Index — The folder contains 26 items: 5 screenshots of the running app, 20 reference photographs |
| 64 | `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md` | tracked | 125 | Accessibility and localisation — The reviewer's finding was that the app is usable but not navigable, and English-only for a mar |
| 65 | `docs/verification/ANDROID_BUILD_BLOCKED.md` | tracked | 189 | Android build: verified on a real runner — The debug APK is built, not inferred. Everything below the historical section is the record of  |

## Historical evidence (frozen) — 153 file(s)

| # | Path | Git | Lines | What it contains |
|---|---|---|---|---|
| 1 | `ANALYSIS_SUMMARY.md` | tracked | 30 | State Audit - 2026-10-24 |
| 2 | `ASSESSMENT_REPORT.md` | tracked | 473 | ASSESSMENT REPORT — Skills Exchange — 1. Inspected the actual source tree, build files, security rules, Cloud Functions, tests, confi |
| 3 | `AUDIT_PREP.md` | tracked | 68 | Skills Exchange Project — Audit Preparation — PYEOF |
| 4 | `AUDIT_THREE_PERSONAS.md` | tracked | 148 | Multi-Perspective Platform Audit: Worker, Client, and Administrator — The platform has established foundational infrastructure: strict Firestore authorization rules, |
| 5 | `CI_INTEGRITY_HARDENING_REPORT.md` | tracked | 473 | CI INTEGRITY HARDENING — WORKFLOW PARSER, GATE ARCHITECTURE, AND REPOS — PR #177 replaced substring matching in three CI guards with a structured reader of the workflow |
| 6 | `COVERAGE_ARCHITECTURE_REPORT.md` | tracked | 253 | Coverage Architecture Report — R15c-5 — Two independent faults in one configuration: |
| 7 | `COVERAGE_REPAIR_REPORT.md` | tracked | 246 | Coverage Repair Report — PR #175 post-merge regression — The approved repair (exclude `lib/index.js` from the unit coverage denominator) was implemented |
| 8 | `HANDOFF_ANTIGRAVITY.md` | tracked | 174 | Handoff brief — Skills Exchange, Prompt-5 verification — This file is written so that an agent with no memory of the previous sessions can pick the work |
| 9 | `INDEPENDENT_FINAL_VERIFICATION_REPORT.md` | tracked | 1335 | Independent Final Verification Report — Fixtures lived in `/tmp` only and were deleted; the workspace was verified byte-identical to a  |
| 10 | `POST_MERGE_CI_REMEDIATION_REPORT.md` | tracked | 645 | POST-MERGE CI INTEGRITY REMEDIATION — diff contains only remediation) |
| 11 | `POST_MERGE_VERIFICATION_REPORT.md` | tracked | 225 | Post-Merge Verification Report — PR #175 — The merge is real and its content is complete. `git diff b578764 2098b7d` is **empty** — the me |
| 12 | `POST_PR177_GUARD_HARDENING_REPORT.md` | tracked | 510 | POST-PR177 GUARD HARDENING — C1, C2, C3 — production logic, no Firebase rules, no indexes, no auth, no payments, no coverage thresholds,  |
| 13 | `PR_176_INDEPENDENT_REVIEW.md` | tracked | 395 | PR #176 — INDEPENDENT TECHNICAL REVIEW — CI was verified on **four** distinct commits (`9f82d29`→ no run, see below; `aa56fbd`, `8b9e4ef |
| 14 | `PR_177_INDEPENDENT_REVIEW.md` | tracked | 385 | PR #177 — INDEPENDENT REVIEW — The implementation is **substantively correct**. Every objective in the assignment is met, the  |
| 15 | `PR_178_INDEPENDENT_FINAL_REVIEW.md` | tracked | 598 | PR #178 — INDEPENDENT FINAL ADVERSARIAL CI INTEGRITY AND WORKFLOW SECU — reasoning in `CI_INTEGRITY_HARDENING_REPORT.md` (§4, §7.1) can no longer be reproduced against  |
| 16 | `PR_178_INDEPENDENT_REVIEW.md` | tracked | 283 | INDEPENDENT REVIEW — PR #178 — All three findings are genuinely fixed, and I could not bypass any of them. The PR is **safe to |
| 17 | `REGRESSION_HARDENING_REPORT.md` | tracked | 298 | Regression Test Hardening Report — 19 new tests. Suite 681 → **700**, all passing. |
| 18 | `REVIEWER_EXECUTION_STATE.md` | tracked | 68 | REVIEWER EXECUTION STATE — Prompt 2 (strict sequential review) — 1. R01 Architecture & Codebase Integrity — **completed (FAIL)** |
| 19 | `REVIEWER_IMPLEMENTATION_STATE.md` | tracked | 664 | REVIEWER IMPLEMENTATION STATE — Prompt 4 (strict one-reviewer-at-a-tim — Buildability proven on a runner (run 44694282419): `:app:compileDebugKotlin` success, 355/355 u |
| 20 | `REVIEWER_REGISTER.md` | tracked | 203 | REVIEWER REGISTER — Skills Exchange — A reviewer may only move to `submitted` with all 11 sections complete and every claim cited or  |
| 21 | `REVIEW_PLAN.md` | tracked | 199 | REVIEW PLAN — Skills Exchange Independent Review Programme — 1. Replace assertion-based status ("97/97 completed", "BUILD SUCCESSFUL") with reproducible, ci |
| 22 | `TEST_GUARD_HARDENING_REPORT.md` | tracked | 360 | Test Guard Hardening and Coverage Transparency — R16 — The independent review of PR #176 found that the coverage *architecture* was sound but the *gua |
| 23 | `TXT_FILE_AUDIT.md` | tracked | 2 | TXT FILE AUDIT - Skills Exchange Project |
| 24 | `VERIFICATION_EXECUTION_STATE.md` | tracked | 830 | VERIFICATION EXECUTION STATE — numbering R01 → R15 · **Updated:** 2026-11-24 (R04 re-verified at `4afb8f2`) |
| 25 | `VERIFICATION_MASTER_REGISTER.md` | tracked | 75 | VERIFICATION MASTER REGISTER — reviewer). |
| 26 | `VERIFICATION_REPORT.md` | tracked | 204 | Repository Verification Report — Three independent checks: |
| 27 | `_device_test/DEVICE_TEST_REPORT.md` | tracked | 361 | Skills Exchange — Real-Device Test Report — every path tested **except** the Map View tab, which reliably kills the process, and the gated |
| 28 | `audit/AUDIT_METHOD.md` | tracked | 70 | AUDIT METHOD AND EVIDENCE RULES — This file fixes the method so every reviewer is judged the same way. It is part of the audit re |
| 29 | `audit/MATCHING_ASSESSMENT.md` | tracked | 278 | MATCH-001 — Architecture assessment: intelligent matching and dispatch — This document answers the 15 questions the brief requires before any code is written. Every cla |
| 30 | `audit/MATCHING_DESIGN.md` | tracked | 203 | MATCH-002 — Matching and dispatch design — This fixes the schema, the eligibility precedence, the ranking formula and the state transition |
| 31 | `audit/REPORT_18_REQ37_50.md` | tracked | 148 | §18 Final report — requirements 37–50 — Date: 2026-11-24 · Branch: `arena/15535ed2-skills-exchange` · HEAD: `8180910` (== `origin/main` |
| 32 | `audit/REQUIREMENT_STATUS_AUDIT.md` | tracked | 115 | Requirement status audit — all assignments — Date: 2026-12-11 · Branch `arena/15535ed2-skills-exchange` · HEAD `f52ebba` (== `origin/main`,  |
| 33 | `audit/REVIEWER_01.md` | tracked | 263 | REVIEWER 1 — Project Architecture and Application Structure — execution entry points. |
| 34 | `audit/REVIEWER_02.md` | tracked | 236 | REVIEWER 2 — Authentication — handling, logout, account creation and recovery, Android/web OAuth client configuration. |
| 35 | `audit/REVIEWER_03.md` | tracked | 145 | REVIEWER 3 — User Profiles and Account Management — record — so a returning user never inherits a stranger's fields. |
| 36 | `audit/REVIEWER_04.md` | tracked | 181 | REVIEWER 4 — User Roles and Permissions — There is **no role enum** (grep for `enum class *Role` returns nothing). Roles are string liter |
| 37 | `audit/REVIEWER_05.md` | tracked | 170 | REVIEWER 5 — Worker Registration — machine (`NOT_STARTED \| DRAFT \| SUBMITTED \| APPROVED \| CHANGES_REQUIRED \| REJECTED`) and a |
| 38 | `audit/REVIEWER_06.md` | tracked | 167 | REVIEWER 6 — Worker Verification — (`guarantorIntake.ts`) form a genuine anti-fraud gate. Verified behaviours: |
| 39 | `audit/REVIEWER_07.md` | tracked | 142 | REVIEWER 7 — Skills and Service Categories — 125 entries, `srv_001`–`srv_125`, **no duplicate IDs**, distributed across exactly five categor |
| 40 | `audit/REVIEWER_08.md` | tracked | 160 | REVIEWER 8 — Client Job Creation — nothing — when there is no authoritative uid**. `postedByUid` is written from that value; the f |
| 41 | `audit/REVIEWER_09.md` | tracked | 140 | REVIEWER 9 — Job Discovery and Matching — rating, capped at 500; the repository's `providers` flow is built on it (`Repo:48`) and the |
| 42 | `audit/REVIEWER_10.md` | tracked | 152 | REVIEWER 10 — Quotes and Bidding — is finite, positive and non-NaN; the hours are finite, positive and non-NaN; the job exists; th |
| 43 | `audit/REVIEWER_11.md` | tracked | 142 | REVIEWER 11 — Job Lifecycle and Status Management — (`:34-46`) covering `DRAFT → POSTED → QUOTING → WORKER_SELECTED → ACCEPTED → WORKER_EN_ROUTE → |
| 44 | `audit/REVIEWER_12.md` | tracked | 132 | REVIEWER 12 — Booking and Scheduling — shown back, stored and ever consulted. |
| 45 | `audit/REVIEWER_13.md` | tracked | 144 | REVIEWER 13 — Location and Mapping — from the manual district pickers. |
| 46 | `audit/REVIEWER_14.md` | tracked | 146 | REVIEWER 14 — Photos and File Uploads — bytes are bounded, and which of it a user can actually reach. |
| 47 | `audit/REVIEWER_15.md` | tracked | 148 | REVIEWER 15 — Messaging and Communication — system notifications, the chat surface, and SMS. |
| 48 | `audit/REVIEWER_16.md` | tracked | 181 | REVIEWER 16 — Notifications — the ones nobody can read. |
| 49 | `audit/REVIEWER_17.md` | tracked | 189 | REVIEWER 17 — Payments and Financial Transactions — Every money collection refuses client writes: `momo_transactions` (`create: if false`, `update: |
| 50 | `audit/REVIEWER_18.md` | tracked | 156 | REVIEWER 18 — Escrow and Job Completion Protection — Three independent guards keep `RELEASED_TO_WORKER` server-owned: |
| 51 | `audit/REVIEWER_19.md` | tracked | 166 | REVIEWER 19 — Reviews and Ratings — to exist and be `COMPLETED` with released escrow, refuses a self-rating, and refuses a subject  |
| 52 | `audit/REVIEWER_20.md` | tracked | 167 | REVIEWER 20 — Admin System — There is no client-side gate that matters. `isAdmin(context)` delegates to `checkAdminCaller`,  |
| 53 | `audit/REVIEWER_21.md` | tracked | 157 | REVIEWER 21 — Database and Data Integrity — Twenty-three migrations cover 11→34 with no gap and no duplicate, and |
| 54 | `audit/REVIEWER_22.md` | tracked | 171 | REVIEWER 22 — Firebase and Backend Architecture — infrastructure files that describe them agree with what the code actually runs. |
| 55 | `audit/REVIEWER_23.md` | tracked | 171 | REVIEWER 23 — Security and Privacy — transmits it. The authentication and authorization layers are R07's and R11's; this review asks |
| 56 | `audit/REVIEWER_24.md` | tracked | 162 | REVIEWER 24 — Offline Functionality and Synchronisation — it tells the user. The queue's bookkeeping was reviewed under R21; this review asks whether the |
| 57 | `audit/REVIEWER_25.md` | tracked | 162 | REVIEWER 25 — Error Handling and Reliability — whether it is reported to anyone, and whether the mechanism that catches it can itself turn suc |
| 58 | `audit/REVIEWER_26.md` | tracked | 146 | REVIEWER 26 — User Interface and User Experience — semantics, text scaling, touch targets, and the states that tell them what just happened. |
| 59 | `audit/REVIEWER_27.md` | tracked | 130 | REVIEWER 27 — Performance and Resource Management — never torn down, and reads that grow without a bound. |
| 60 | `audit/REVIEWER_28.md` | tracked | 137 | REVIEWER 28 — Testing and Quality Assurance — counts are true, that a green build means something, and that the audit's own evidence claims h |
| 61 | `audit/REVIEWER_29.md` | tracked | 155 | REVIEWER 29 — Build, Release and Deployment — and the gate that decides what is allowed to reach production. |
| 62 | `audit/REVIEWER_30.md` | tracked | 468 | REVIEWER 30 — Complete End-to-End Production Readiness — twenty-nine reviews found: **could this be released to a real user with real money today, and i |
| 63 | `audit/REVIEW_INDEX.md` | tracked | 149 | PRODUCTION READINESS AUDIT — Review Index — decide status (see `audit/AUDIT_METHOD.md`). |
| 64 | `docs-ui-ux-audit/README.md` | tracked | 55 | UI/UX Screenshot Audit Collection — Genuine screenshots captured from a physical Samsung SM-A025F device (Android 12) running Skill |
| 65 | `docs-ui-ux-audit/audit-observations.md` | tracked | 84 | UI/UX Audit Observations — This document records visible UI/UX issues found during screenshot capture. Do not redesign or  |
| 66 | `docs-ui-ux-audit/screenshot-index.md` | tracked | 39 | Screenshot Index |
| 67 | `review_results/MASTER_REVIEW_FINDINGS.md` | tracked | 171 | MASTER REVIEW FINDINGS — Skills Exchange — This report consolidates every issue raised by the 15 individual reports in this directory. Dup |
| 68 | `review_results/R01_ARCHITECTURE.md` | tracked | 77 | R01 — Principal Software Architect & Codebase Integrity Reviewer — Module/package layout, structural validity of every Kotlin file, class sizes and responsibility |
| 69 | `review_results/R02_ANDROID_CLIENT.md` | tracked | 79 | R02 — Senior Android Client Engineer (Kotlin/Compose) — All screens and components, state hoisting, lifecycle/process-death survival, permission handli |
| 70 | `review_results/R03_BACKEND.md` | tracked | 78 | R03 — Backend & Cloud Functions Engineer — All 4,027 lines of TypeScript: callables, scheduled jobs, Firestore trigger, HTTP webhook, shar |
| 71 | `review_results/R04_DATA.md` | tracked | 73 | R04 — Data & Persistence Integrity Engineer — 18 entities, schema v27, 16 migrations, DAO queries, transaction boundaries, Room↔Firestore con |
| 72 | `review_results/R05_INTEGRATIONS.md` | tracked | 74 | R05 — API & External Integrations Engineer — Every outbound integration from call site to transport, credential handling, failure behaviour, |
| 73 | `review_results/R06_AUTH.md` | tracked | 77 | R06 — Authentication & Authorization Engineer — Every path that can set `isAuthenticated`, credential exchange, `SessionManager`/DataStore sess |
| 74 | `review_results/R07_SECURITY.md` | tracked | 84 | R07 — Application Security Engineer — All rules files, manifest and backup configuration, release build settings, secret handling, st |
| 75 | `review_results/R08_PAYMENTS.md` | tracked | 80 | R08 — Payments, Escrow & Financial Controls Auditor — Every money mutation from UI to Room to Firestore to callable; fee computation; escrow state ma |
| 76 | `review_results/R09_PRIVACY.md` | tracked | 77 | R09 — Privacy, KYC & Regulatory Compliance Reviewer — Personal data collected and where it lives, KYC/guarantor storage, consent records, deletion ca |
| 77 | `review_results/R10_SAFETY.md` | tracked | 80 | R10 — Safety, Trust & Fraud Prevention Reviewer — SOS raise and dispatch, alert delivery, PIN generation/verification/display, abuse reporting, d |
| 78 | `review_results/R11_QA.md` | tracked | 77 | R11 — QA & Test Engineering Lead — Test sources, runners, coverage tooling, CI wiring, critical-path coverage, reproducibility of |
| 79 | `review_results/R12_UI_UX_A11Y.md` | tracked | 76 | R12 — UI/UX & Accessibility Specialist — Screen structure, state feedback, accessibility labels and semantics, text sizing, contrast, lo |
| 80 | `review_results/R13_PERFORMANCE.md` | tracked | 78 | R13 — Performance, Scalability & Reliability Engineer — Startup/init path, coroutine lifetimes, listener and polling behaviour, offline queue, APK/asse |
| 81 | `review_results/R14_DEVOPS.md` | tracked | 76 | R14 — DevOps, Release Engineering & Supply Chain Reviewer — CI definitions, Gradle/JDK configuration, wrapper executability, signing material, build output |
| 82 | `review_results/R15_DOCUMENTATION.md` | tracked | 79 | R15 — Documentation & Requirements Traceability Auditor — All root Markdown and `prd.json`, requirement identifiers, claim-to-code consistency, link port |
| 83 | `review_results/README.md` | tracked | 82 | Review Results — Independent Execution (Prompt 2) — This directory contains the executed output of the 15-reviewer programme defined in `reviewers/ |
| 84 | `review_results/REVIEW_COVERAGE_MATRIX.md` | tracked | 76 | REVIEW COVERAGE MATRIX — Coverage is measured by evidence produced, not by files opened. A component is "Examined" only  |
| 85 | `review_results/prompt2/COVERAGE_MATRIX.md` | tracked | 28 | REVIEW COVERAGE MATRIX — Prompt-2 strict sequential cycle — No JDK, Gradle runtime or Android SDK; no Firebase project/emulator/CLI; no MTN, Africa's Talki |
| 86 | `review_results/prompt2/MASTER_FINDINGS.md` | tracked | 61 | MASTER FINDINGS — Prompt-2 strict sequential cycle — This file consolidates the 15 reports in this directory. It does not replace the first-cycle |
| 87 | `review_results/prompt2/REVIEW_01.md` | tracked | 135 | R01 — Principal Software Architect & Codebase Integrity Reviewer (Prom — Read the full R01 instruction file and the project architecture documents (`README.md`, |
| 88 | `review_results/prompt2/REVIEW_02.md` | tracked | 127 | R02 — Senior Android Client Engineer (Kotlin / Jetpack Compose) — Onboarding (phone, OTP, Google, district, GPS), main shell (drawer/tabs/admin sheets), job post |
| 89 | `review_results/prompt2/REVIEW_03.md` | tracked | 123 | R03 — Backend & Cloud Functions Engineer — unauthenticated callers and on a missing `admin` claim. |
| 90 | `review_results/prompt2/REVIEW_04.md` | tracked | 95 | R04 — Data & Persistence Integrity Engineer — migration chain exists. Entities: 18 `@Entity` classes in `Entities.kt` (826 lines). No exporte |
| 91 | `review_results/prompt2/REVIEW_05.md` | tracked | 109 | R05 — API & External Integrations Engineer — The class is a leftover client abstraction; the real SMS path is server-side (`onJobCreated`, |
| 92 | `review_results/prompt2/REVIEW_06.md` | tracked | 97 | R06 — Authentication & Identity Engineer — firestoreDeleted = deleteUserFirestoreData(userId, jobIds) |
| 93 | `review_results/prompt2/REVIEW_07.md` | tracked | 109 | R07 — Application Security Engineer — No `allow read: if true` exists in `firestore.rules`; Storage has three public-read scopes |
| 94 | `review_results/prompt2/REVIEW_08.md` | tracked | 109 | R08 — Payments, Escrow & Financial Controls Auditor — provider call** in that function and **no trigger** on `momo_payouts` that would process the qu |
| 95 | `review_results/prompt2/REVIEW_09.md` | tracked | 100 | R09 — Privacy, KYC & Regulatory Compliance Reviewer — is **no call site** in any screen or ViewModel (grep: only the service definition). The privacy |
| 96 | `review_results/prompt2/REVIEW_10.md` | tracked | 93 | R10 — Safety, Trust & Fraud Prevention Reviewer — Gap: dispatch outcome (`NO_RECIPIENTS`, `FAILED`) is written only on the Firestore incident; th |
| 97 | `review_results/prompt2/REVIEW_11.md` | tracked | 106 | R11 — QA & Test Engineering Lead — (no repeated-run evidence). |
| 98 | `review_results/prompt2/REVIEW_12.md` | tracked | 106 | R12 — UI/UX & Accessibility Specialist — several hundred literals across 26 components and the ViewModel. |
| 99 | `review_results/prompt2/REVIEW_13.md` | tracked | 101 | R13 — Performance, Scalability & Reliability Engineer — (grep in Gradle files = 0). Production failures are invisible except through Cloud Functions lo |
| 100 | `review_results/prompt2/REVIEW_14.md` | tracked | 95 | R14 — DevOps, Release Engineering & Supply Chain Reviewer — Missing: Android compile/unit tests (explicitly deferred), lint/detekt, rules emulator, depende |
| 101 | `review_results/prompt2/REVIEW_15.md` | tracked | 93 | R15 — Documentation & Requirements Traceability Auditor — Mechanical checks pass because they were repaired in the remediation programme (REM-069/070/071 |
| 102 | `reviewer_completions/REVIEWER_01_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 103 | `reviewer_completions/REVIEWER_02_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 104 | `reviewer_completions/REVIEWER_03_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 105 | `reviewer_completions/REVIEWER_04_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 106 | `reviewer_completions/REVIEWER_05_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 107 | `reviewer_completions/REVIEWER_06_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 108 | `reviewer_completions/REVIEWER_07_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 109 | `reviewer_completions/REVIEWER_08_DONE.md` | tracked | 1 | I finished the work for this reviewer. |
| 110 | `reviewer_completions/REVIEWER_09_DONE.md` | tracked | 51 | REVIEWER_09 — Privacy, KYC & Regulatory Compliance: DONE — I finished the work for this reviewer. |
| 111 | `reviewer_completions/REVIEWER_10_DONE.md` | tracked | 52 | REVIEWER_10 — Safety, Trust & Fraud Prevention: DONE — I finished the work for this reviewer. |
| 112 | `reviewer_completions/REVIEWER_11_DONE.md` | tracked | 63 | REVIEWER_11 — QA & Test Engineering: DONE — I finished the work for this reviewer. |
| 113 | `reviewer_completions/REVIEWER_12_DONE.md` | tracked | 47 | REVIEWER_12 — UI/UX & Accessibility: DONE — I finished the work for this reviewer. |
| 114 | `reviewer_completions/REVIEWER_13_DONE.md` | tracked | 56 | REVIEWER_13 — Performance, Scalability & Reliability: DONE — I finished the work for this reviewer. |
| 115 | `reviewer_completions/REVIEWER_14_DONE.md` | tracked | 46 | REVIEWER_14 — DevOps, Release Engineering & Supply Chain: DONE — I finished the work for this reviewer. |
| 116 | `reviewer_completions/REVIEWER_15_DONE.md` | tracked | 46 | REVIEWER_15 — Documentation, Status Accuracy & Traceability: DONE — I finished the work for this reviewer. This was the last of the fifteen rounds. |
| 117 | `reviewers/API_INTEGRATION_REVIEWER.md` | tracked | 79 | R05 — API & External Integrations Engineer — R05 (PRD story `RVW-005`, Priority P1). Depends on R01. |
| 118 | `reviewers/AUTH_REVIEWER.md` | tracked | 77 | R06 — Authentication & Identity Engineer — R06 (PRD story `RVW-006`, Priority P0). Depends on R01. |
| 119 | `reviewers/DATA_REVIEWER.md` | tracked | 77 | R04 — Data & Persistence Integrity Engineer — R04 (PRD story `RVW-004`, Priority P1). Depends on R01 build gate. |
| 120 | `reviewers/DEVOPS_REVIEWER.md` | tracked | 79 | R14 — DevOps, Release Engineering & Supply Chain Reviewer — R14 (PRD story `RVW-014`, Priority P0). Runs alongside R01 as the second gate; most other revie |
| 121 | `reviewers/DOCUMENTATION_REVIEWER.md` | tracked | 78 | R15 — Documentation & Requirements Traceability Auditor — R15 (PRD story `RVW-015`, Priority P1). Runs last in the main wave and again after remediation, |
| 122 | `reviewers/PAYMENTS_REVIEWER.md` | tracked | 81 | R08 — Payments, Escrow & Financial Controls Auditor — R08 (PRD story `RVW-008`, Priority P0). Depends on R01; coordinate with R03 (implementation) an |
| 123 | `reviewers/PERFORMANCE_RELIABILITY_REVIEWER.md` | tracked | 80 | R13 — Performance, Scalability & Reliability Engineer — R13 (PRD story `RVW-013`, Priority P1). Depends on R01. |
| 124 | `reviewers/PRIVACY_COMPLIANCE_REVIEWER.md` | tracked | 81 | R09 — Privacy, KYC & Regulatory Compliance Reviewer — R09 (PRD story `RVW-009`, Priority P0). Depends on R01; can run in parallel with R07. |
| 125 | `reviewers/QA_REVIEWER.md` | tracked | 76 | R11 — QA & Test Engineering Lead — R11 (PRD story `RVW-011`, Priority P1). Depends on R01; must run before any PASS verdict is acc |
| 126 | `reviewers/SAFETY_FRAUD_REVIEWER.md` | tracked | 82 | R10 — Safety, Trust & Fraud Prevention Reviewer — R10 (PRD story `RVW-010`, Priority P0). Depends on R01; coordinate with R08 on financial fraud  |
| 127 | `reviewers/SECURITY_REVIEWER.md` | tracked | 79 | R07 — Application Security Engineer — R07 (PRD story `RVW-007`, Priority P0). Depends on R01 for compilable source; rules analysis ca |
| 128 | `reviewers/UI_UX_ACCESSIBILITY_REVIEWER.md` | tracked | 79 | R12 — UI/UX & Accessibility Specialist — R12 (PRD story `RVW-012`, Priority P1). Depends on R01 for compilable UI. |
| 129 | `reviewers/reports/README.md` | tracked | 60 | Reviewer Reports — Output Convention — This directory holds the evidence output of the 15-reviewer programme. All 15 reviews were exec |
| 130 | `reviewers/reports/REVIEW_01.md` | tracked | 200 | REVIEW 01 — Principal Software Architect & Codebase Integrity — $ find app/src -name '*.kt' \| wc -l                 → 110 |
| 131 | `reviewers/reports/REVIEW_02.md` | tracked | 73 | REVIEW-02 — Android Client Review — Every file in `ui/screens/`, `ui/components/`, `ui/viewmodel/`, `MainActivity.kt` and the Compo |
| 132 | `reviewers/reports/REVIEW_03.md` | tracked | 77 | REVIEW-03 — Backend / Cloud Functions Review — All 4,027 lines of TypeScript in `functions/src/` were enumerated; every export was inspected f |
| 133 | `reviewers/reports/REVIEW_04.md` | tracked | 69 | REVIEW-04 — Data / Persistence Review — coverage were checked by configuration, not assumption. |
| 134 | `reviewers/reports/REVIEW_05.md` | tracked | 77 | REVIEW-05 — Integrations Review — Every outbound integration was traced from call site to transport: Africa's Talking (SMS/OTP),  |
| 135 | `reviewers/reports/REVIEW_06.md` | tracked | 79 | REVIEW-06 — Authentication & Authorization Review — Traced every path that can set `isAuthenticated`, every credential exchange, `SessionManager`, |
| 136 | `reviewers/reports/REVIEW_07.md` | tracked | 85 | REVIEW-07 — Application Security Review — Full read of `firestore.rules` (353 lines) and `storage.rules`; manifest and backup configurati |
| 137 | `reviewers/reports/REVIEW_08.md` | tracked | 83 | REVIEW-08 — Payments & Escrow Review — Traced every money mutation from UI to Room to Firestore to callable. Verified the hardened pat |
| 138 | `reviewers/reports/REVIEW_09.md` | tracked | 82 | REVIEW-09 — Privacy, KYC & Compliance Review — In-app privacy/consent copy, KYC and guarantor data models, storage rules for identity document |
| 139 | `reviewers/reports/REVIEW_10.md` | tracked | 79 | REVIEW-10 — Safety, Trust & Fraud Review — SOS raise/dispatch path, doorstep PIN, ratings and reviews, reports/disputes, guarantor verific |
| 140 | `reviewers/reports/REVIEW_11.md` | tracked | 79 | REVIEW-11 — QA & Test Strategy Review — Counted and sampled all test sources: 41 files, **355 `@Test` in `src/test` plus 1 in `src/andr |
| 141 | `reviewers/reports/REVIEW_12.md` | tracked | 83 | REVIEW-12 — UI/UX, Accessibility & Localisation Review — Static review of 100+ composables in `ui/screens/` and `ui/components/` plus the theme. Counts  |
| 142 | `reviewers/reports/REVIEW_13.md` | tracked | 77 | REVIEW-13 — Performance, Reliability & Observability Review — Startup/init path, coroutine lifetimes, listener/polling behaviour, offline handling, APK and a |
| 143 | `reviewers/reports/REVIEW_14.md` | tracked | 240 | REVIEW 14 — DevOps, Release Engineering & Supply Chain — Out of scope (owned elsewhere): source syntax (R01), app runtime (R02/R13), rules semantics (R0 |
| 144 | `reviewers/reports/REVIEW_15.md` | tracked | 81 | REVIEW-15 — Documentation & Traceability Review — All root Markdown (README, README_AI, AGENTS, AGENT_STATE, TASKS, CHANGELOG, DECISIONS, |
| 145 | `verification/kotlin-check/README.md` | tracked | 72 | Partial Kotlin verification — This directory exists to answer one question without a working Android toolchain: **do the sour |
| 146 | `verification/reports/APP_LAUNCH_VIDEO.md` | tracked | 5 | App launch video — At the user's request, the app plays the recently uploaded `THIS ONE.mp4` from their Google Dri |
| 147 | `verification/reports/R04_WALLET_HISTORY_RETENTION_NOTE.md` | tracked | 5 | R04 local wallet history retention safeguard — The production logout cache clear already retained wallet ledger and withdrawal rows and their  |
| 148 | `verification/reports/UGANDA_ADMIN_UNITS_HANDOFF.md` | tracked | 74 | Uganda administrative units — implementation and reviewer handoff — current verification gate. Do not advance, skip or run reviewers in parallel because of this ha |
| 149 | `verification/reports/VERIFICATION_01.md` | tracked | 211 | VERIFICATION_01 — R01: Principal Software Architect & Codebase Integri — against `168593a` (`main`) with the verification artefacts on `arena/fdf917aa-skills-exchange`. |
| 150 | `verification/reports/VERIFICATION_02.md` | tracked | 177 | VERIFICATION_02 — R02: Senior Android Client Engineer (Kotlin / Jetpac — stated rather than smoothed over (§5). |
| 151 | `verification/reports/VERIFICATION_03.md` | tracked | 175 | VERIFICATION_03 — R03: Backend & Cloud Functions Engineer — Sources read in full first: `reviewers/BACKEND_REVIEWER.md` (79 lines), |
| 152 | `verification/reports/VERIFICATION_04.md` | tracked | 1220 | VERIFICATION_04 — R04: Data & Persistence Integrity Engineer — Sources read first: `reviewers/DATA_REVIEWER.md` (77 lines), `review_results/prompt2/REVIEW_04. |
| 153 | `verification/reports/VERIFICATION_05.md` | tracked | 258 | VERIFICATION_05 — REM-059 / REM-025 / REM-053 / REM-009 / REM-066 / RE — re-measured and, where the code could be written here, written. |

## Derived snapshot — 3 file(s)

| # | Path | Git | Lines | What it contains |
|---|---|---|---|---|
| 1 | `transfer/README.md` | tracked | 163 | GAP-005 Windows emulator package — transfer instructions — This package was **not** transferred to your machine. It exists in my workspace and is delivere |
| 2 | `transfer/files/docs/qa/GAP5_EMULATOR_TEST_PLAN.md` | tracked | 239 | GAP5 emulator test plan — This document is the specification an operator works from once a JDK and `firebase-tools` are |
| 3 | `transfer/files/docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md` | tracked | 199 | GAP-005 — running the emulator suite on Windows — Copy-and-paste PowerShell for executing the GAP-005 emulator tests on a Windows development mac |

## Generated — 1 file(s)

| # | Path | Git | Lines | What it contains |
|---|---|---|---|---|
| 1 | `app/schemas/com.example.data.db.AppDatabase/README.md` | tracked | 17 | Exported Room schemas — These files are written by Room during compilation because `AppDatabase` sets `exportSchema = t |

## How this was produced

```bash
git ls-files '*.md' | wc -l          # 234
git ls-files --others --exclude-standard '*.md' | wc -l   # 0 untracked
git ls-files --others --ignored --exclude-standard '*.md' | wc -l  # 655 ignored
```

Each row's description is taken from the file's own first heading and first prose sentence, not from
its filename. A row saying "(no prose)" is a file whose content is a table or list only — the reviewer
completion declarations are the main example.

## Relationship to `docs/DOCUMENT_MAP.md`

The map assigns every one of these 234 files a **role, an authority rank and an owner**, and
`scripts/check_document_map.mjs` fails when a tracked `.md` matches neither an exact row nor a declared
glob. This inventory answers *what is in each file*; the map answers *who owns it and which document wins
a disagreement*. They are deliberately different documents and neither duplicates the other.

