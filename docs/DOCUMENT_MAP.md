# Document Map — role, authority and owner

REM-072: this repository has several long-lived documents that once overlapped. The rule below
makes precedence explicit. If two documents disagree, the higher row wins; the lower document must
be corrected rather than followed.

| Document | Role | Authority (highest first) | Owner | Update rule |
|---|---|---|---|---|
| `requirement_file.md` | Product requirements (what the product must do) | 1 | Product owner | Appended/changed only with a stated product decision; never silently rewritten by an implementation task |
| `prd.json` | Machine-readable story/task state (what is planned, in progress or done) | 2 | Engineering lead | Status changes must cite evidence; `last_updated` and the relevant `status_note` are updated together |
| `IMPLEMENTATION_ROADMAP.md` | Remediation plan: task → finding, dependencies, tests, acceptance, evidence | 3 | Engineering lead | Plan changes only; execution status lives in `prd.json` and `TASKS.md` |
| `review_results/MASTER_REVIEW_FINDINGS.md` | Consolidated, immutable review findings (`MR-0NN`) | 4 | Independent reviewers | Never edited to reflect a fix; fixes are evidenced in code/tests and task state |
| `reviewers/reports/*.md`, `review_results/R*.md` | Original reviewer evidence | 5 (historical record) | Independent reviewers | Never edited during implementation; a later review supersedes, it does not rewrite |
| Source code and `firestore.rules` / `storage.rules` | Actual behaviour | 6 (ground truth for what ships) | Engineering | Must be consistent with rows 1–5; discrepancies are defects, not documentation errors |
| `TASKS.md` | Human-readable task tracking | 7 | Engineering lead | Mirrors `prd.json`; update both in the same commit |
| `REMAINING_TASKS.md` | Verified status of the remaining-task list; each item cites the source that implements it, or states plainly that it cannot be verified in this environment | 7 | Engineering lead | Rewritten from source evidence only; a task may be marked implemented only with a file/line citation. Never mark a task complete on the basis of a prior progress note |
| `AGENT_STATE.md` | Chronological engineering log of agent sessions | 8 (history) | Engineering agent | Prepend a dated entry per session; never rewrite earlier entries |
| `HANDOFF_ANTIGRAVITY.md` | Self-contained point-in-time handoff brief for moving the work to another agent/editor; restates position, open VC items and traps | 9 (derived summary) | Verification lead | A frozen snapshot with a stated commit and date — never the authority for current state; `VERIFICATION_EXECUTION_STATE.md` wins if they disagree |
| `CHANGELOG.md` | User-visible change history | 9 | Engineering | Prepend under the current date; one entry per merged change set |
| `DECISIONS.md` | Architecture decision records | 10 | Engineering lead | Append a new ADR; supersede rather than edit an accepted decision |
| `README.md` | Orientation for newcomers | 11 | Product owner | Kept short; must link to this map rather than restate requirements |
| `AGENTS.md`, `README_AI.md` | Instructions for automation | 12 | Engineering lead | Changed only when the workflow changes |
| `docs/traceability.md` | Requirement → code → test matrix | 4 (supplements findings) | Engineering lead | Updated when a requirement, implementation file or test changes |
| `docs/privacy/RETENTION.md` | Retention schedule, legal holds and the deletion sweep that enforces them | 3 | Engineering lead | Changed in the same commit as `RETENTION_POLICY` (`functions/src/retention.ts`); the table must match the constant |
| `docs/privacy/DSAR.md` | Operating procedure for access and erasure requests | 3 | Engineering lead | Must describe what the code does; corrected in the same change as `deleteMyAccount` / `exportMyData` |
| `docs/privacy/ROPA.md` | Record of processing: category, subject, purpose, basis, location, recipient, retention | 3 | Engineering lead | Updated with `RETENTION_POLICY` and `storage.rules`; gaps are listed rather than smoothed over |
| `docs/privacy/PROCESSORS.md` | Processor list, data categories, transfer basis | 3 | Engineering lead | A processor is added here before it is enabled in production |
| `docs/privacy/CRASH_REPORTING.md` | **Proposal, not policy:** what a crash report may contain, three options, and the five privacy artefacts that must change before a reporter is enabled | 3 | Privacy owner (approval); engineering lead (drafting) | Stays `PROPOSAL` until `DECISIONS.md` records approval with a date; enabling a reporter while this is unapproved breaks `PROCESSORS.md` rule 1 |
| `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` | Complete implementation-status audit of A–M areas and the 12 PR #183 modules, with the evidence type named for every claim | 3 | Engineering lead | Rewritten only from cited file/line evidence and pasted command output; a module, story or screen is never called working because it exists |
| `docs/SKILLS_EXCHANGE_REMAINING_WORK.md` | The actionable remaining-work table (ID, status, missing, needed, dependency, priority), what only the owner can decide, and a six-phase roadmap | 3 | Engineering lead | Every row says what is missing; no row is closed by the existence of a module |
| `docs/PR183_INTEGRATION_AUDIT.md` | Audit of the 12 PR #183 modules against the live system: what invokes each, the verified test taxonomy, the two blockers that stop dispatch firing, the escrow regulatory questions, and a 16-story integration sequence | 3 | Engineering lead | Rewritten only from cited file/line evidence and pasted command output; a module with passing tests is never described as a feature |
| `docs/TRUST_SAFETY_GAP_MATRIX.md` | What is genuinely implemented vs unwired, blocked or not started across trust, safety, privacy and payments, with the executed test count for every claim | 3 | Engineering lead | Updated in the same commit as the code it describes; a capability is called implemented only when a named test file passes, and every Android, rules and payment item states the reason it is blocked | 
| `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` | Ugandan obligations that bear on this product, what the code assumes for each, and the five questions that block launch | 3 | Legal counsel (to review); engineering lead (drafting) | **Draft, not a legal opinion.** Stays DRAFT until a qualified Ugandan lawyer reviews it; no row may be represented as compliance on the strength of this file |
| `docs/safety/SAFETY_DESK_RUNBOOK.md` | Operating procedure for the safety desk: priorities, response targets, triage states, dispatch outcomes, escalation | 3 | Trust & Safety lead | Every number in it is a constant in `functions/src/reports.ts` or `sosStatus.ts`; gaps are listed rather than smoothed over |
| `docs/qa/TEST_STRATEGY.md` | Test inventory, release gates, coverage floors, flake policy and the gap list | 3 | QA lead | Every number in it must come from a command in the document; gaps are listed rather than smoothed over |
| `docs/matching-dispatch-costs.md` | Per-dispatch read and write bounds: the sweep's per-tick cost, the provider query shape and its (absent) index, the district SMS read, and what is not covered | 3 | Engineering lead | Every number is enforced by a test in `functions/test/matchingCost.test.mjs` or `matchingDispatchRunner.test.mjs`; load behaviour is named as unverified rather than claimed |
| `docs/qa/MATCHING_TEST_EVIDENCE.md` | Which suites exist, which actually executed, which cannot run in this environment, and the five races that are real races | 3 | QA lead | Every row comes from `scripts/report_match_test_evidence.mjs`; unexecuted suites are named as unexecuted, never counted as passing |
| `docs/ops/MATCHING_READINESS.md` | Matching phase: what is implemented, what is tested and where, what is deployed (nothing), and the manual actions outstanding in order | 3 | Engineering lead | The three states are kept apart; nothing is claimed as deployed, and each missing item names what it blocks |
| `docs/qa/NOTIFICATIONS.md` | The two notification systems (Firestore + FCM vs the in-app drawer), the field/vocabulary/timestamp mismatches between them, and the read path that does not exist | 3 | QA lead | Every claim names the file that decides it; anything needing a deployed project is marked unverified |
| `docs/qa/RATINGS.md` | How a rating becomes the number on a card, why the displayed field was the forgeable one, and the debt left behind (`completedJobsCount` means rating count; `ratingDocumentId` ambiguity; aggregates are folded, not recomputed) | 3 | QA lead | Every claim names a function, a rule or a test; the rename is written down rather than implied |
| `docs/qa/UPLOADS.md` | The five upload functions, the Storage prefix each writes, its size/type/auth checks and whether anything calls it; the fabricated-path and missing-bytes defects R39 fixed | 3 | QA lead | Every row names the function and the `storage.rules` block; unreachable code is named as unreachable |
| `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md` | Release configuration (version, signing, R8), dependency advisories, the SBOM and licence gate, and the hygiene rules | 3 | Engineering lead | Every number comes from `npm audit`, `report_dependencies.mjs` or a CI run; unexecuted steps are named as such |
| `docs/ops/DEPLOY_AND_ROLLBACK.md` | Deploy commands, the environment gap, and the rollback procedure with its untested drill | 3 | Engineering lead | Procedures only; nothing here has been executed, and §6 says so |
| `docs/ops/RELIABILITY_AND_PERFORMANCE.md` | Offline-queue contract, function runtime presets, provider retry rule, size budget, list bounds and the SLOs that are specified but not wired | 3 | Engineering lead | Each row names its code and its guard; anything unmeasurable is listed as a gap in §8 |
| `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md` | The semantics layer, the measured contrast floors, the localisation state and the counted copy debt | 3 | UI/UX lead | Every ratio comes from `ContrastTest`; unreviewed translations and unrun TalkBack passes are named as gaps |
| `review_results/`, `review_results/prompt2/`, `review_results/archive/` | Independent review reports, cycle matrices, and the plain-text audit dumps moved out of the repository root in R15 | 17 (snapshot; not current state) | Review lead | Append-only; never rewritten to change a verdict |
| `app/schemas/com.example.data.db.AppDatabase/` | Exported Room schemas, and the note explaining why the directory starts at version 27 | 3 (generated) | Data lead | Regenerated by Room on compile; a new schema is committed with the migration that produced it |
| `VERIFICATION_EXECUTION_STATE.md`, `VERIFICATION_MASTER_REGISTER.md`, `verification/reports/` | Prompt-5 independent verification: live position, the fifteen-row approval register, and one report per reviewer with the evidence that decided it | 3 | Verification lead | Written after each reviewer, never in advance; a verdict may only cite a command or run id recorded in the report |
| `docs/DOCUMENT_MAP.md` | This precedence map | 0 (meta) | Engineering lead | Updated whenever a document is added, removed or changes role |
| `SECURITY.md` | Security policy and reporting | 13 | Security lead | Changed only with a security decision |
| `VERIFICATION_REPORT.md`, `REGRESSION_HARDENING_REPORT.md`, `POST_MERGE_VERIFICATION_REPORT.md`, `COVERAGE_REPAIR_REPORT.md`, `COVERAGE_ARCHITECTURE_REPORT.md`, `TEST_GUARD_HARDENING_REPORT.md`, `PR_176_INDEPENDENT_REVIEW.md`, `PR_177_INDEPENDENT_REVIEW.md`, `PR_178_INDEPENDENT_REVIEW.md`, `PR_178_INDEPENDENT_FINAL_REVIEW.md`, `POST_PR177_GUARD_HARDENING_REPORT.md`, `CI_INTEGRITY_HARDENING_REPORT.md`, `POST_MERGE_CI_REMEDIATION_REPORT.md`, `ASSESSMENT_REPORT.md`, `PRODUCTION_READINESS.md`, `ANALYSIS_SUMMARY.md`, `AUDIT_PREP.md`, `AUDIT_THREE_PERSONAS.md`, `REVIEW_PLAN.md`, `REVIEWER_REGISTER.md`, `REVIEWER_EXECUTION_STATE.md`, `REVIEWER_IMPLEMENTATION_STATE.md`, `TXT_FILE_AUDIT.md`, `INDEPENDENT_FINAL_VERIFICATION_REPORT.md` | Point-in-time audits and review operations | 15 (snapshot; not current state) | Review lead | Left as evidence of the date they were produced; current status is read from `prd.json` |

## Conflict examples

- A completed story in `prd.json` contradicted by source code: the source wins; the story is
  reopened with a note (this is why the 2026-11-19 audit found 99 unsupported completions).
- A roadmap acceptance criterion that is weaker than `requirement_file.md`: the requirement wins.
- A reviewer report that names a file/line since refactored: the finding stays historically true;
  the task records the current location and the fix evidence.

## Owner of this map

Engineering lead. It is updated whenever a top-level document is added, removed or changes role.
`scripts/check_document_map.mjs` verifies that every top-level Markdown document and every `docs/`
document is listed and that each listed path exists.
