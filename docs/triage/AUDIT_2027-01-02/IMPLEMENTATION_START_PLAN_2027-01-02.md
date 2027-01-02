# First-implementation plan — January 2 audit snapshot

**Plan state: DRAFT FOR USER APPROVAL — planning only; no implementation or agent dispatch is authorized.**  
**Disposition inherited from the audit: NO-GO for pilot or production.** This plan is a cautious proposal for sequencing and independent evidence review, not a launch decision, owner approval, assignment, or PRD status change.

## 1. Scope, provenance, and current limits

This plan is based on the repository artifacts under `docs/triage/AUDIT_2027-01-02/`, the current `prd.json`, `DECISIONS.md`, `AGENT_STATE.md`, `TASKS.md`, and `CHANGELOG.md`. The audit artifacts identify the inspected source as branch `arena/15535ed2-skills-exchange`, HEAD `6bb7113e4ca913b5566c9ad837cf9b29ce271a33`, with `prd.json` SHA-256 `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` and `DECISIONS.md` SHA-256 `764f6739d76a514b9790652ec8f9a5d11bb4b7019f83178e8ac870f6ef318599`.

**Temporal/provenance warning:** the active session date is 2026-11-24 UTC, while the audit directory and its report are dated 2027-01-02. Treat the later-dated material as a repository snapshot supplied for this task, not proof that future-dated events have independently occurred. Confirm the authoritative snapshot before implementation. The branch note names base `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`; local `git merge-base HEAD main` is `6180d907177e7342934551e58e570facf91c68bc`. Do not assume these bases agree; reconcile before any future integration.

The worktree was already dirty. Preserve the pre-existing changes to `docs/DOCUMENT_MAP.md`, `docs/verification/CONTINUOUS_EXECUTION_REGISTER.json`, `functions/src/momoDisbursement.ts`, `functions/test/momoDisbursement.test.mjs`, `functions/test/payoutCore.test.mjs`, the untracked November reconciliation report, and the existing January audit files. This task adds only this plan. No application source, status, decision, prior audit, or configuration change is authorized here.

The audit reports Functions build/lint and 3,266 Node tests passing, dashboard build and 18 tests passing, plus structural checks. Those are **recorded audit results**, not reruns in this planning turn and not Android, Emulator, CI, deployment, provider, field, or operational evidence. This turn rechecked story consistency (`node scripts/check_story_status.mjs` passes) and structured counts only. No agent/worktree isolation was confirmed: the local worktree list shows the current worktree and a detached older snapshot, which is not evidence of Arena-managed concurrent-agent isolation. The branch context says `pr_open`; no fresh CI/PR checks were polled.

## 2. Non-negotiable scope and safety boundaries

1. **Read-only plan only.** Do not edit `prd.json`, statuses, decisions, source, rules, shared schemas, package/config files, existing audit deliverables, or other agents' work. No implementation, dispatch, commit, push, merge, deployment, provisioning, live user contact, or production operation until separately authorized.
2. **D-86 controls all money boundaries.** Retain the 10% worker deduction policy as 5% commission + 5% maintenance on agreed labour only (materials excluded; no customer platform fee). Do not integrate with or call payment providers; collection verification, escrow/fund holding, refunds, payouts, reconciliation, and money movement remain deferred. The cash-job fee-administration process is unresolved. `CASH_SETTLEMENT_ACKNOWLEDGED` records agreement only; it is not proof of cash payment or fee collection. Do not imply automatic deduction, receipt, or remittance.
3. **Worker-safety invariants stay fail-closed.** Preserve administrator-reviewed KYC, exactly two guarantors, trusted training evidence and authorized approval, and activation only when the authoritative prerequisites are satisfied. Do not add national-ID verification or treat uploads/local study notes as trusted completion. No real applicant data or activation is part of this plan.
4. **Operator boundary:** D-87 records a separate web direction and customer/worker-only Android, not an approved access architecture or operational portal. No operator provisioning, credentials, role broadening, or restoration of native operator screens. Keep sensitive reads/actions purpose-gated and audited; approval and independent review remain required.
5. **Enforcement/privacy/retention:** do not weaken fail-closed authorization, privacy, enforcement, audit, data-rights, retention or legal-hold protections. Do not infer statutory periods or extend D-88 beyond its written dispatch restrictions.
6. **Independent QA:** QA/audit verifies developer work and evidence independently, does not implement or silently edit developers' code, does not self-accept, and does not change story statuses. Findings go back through an explicitly approved correction path.

## 3. Reconciled scope and counts

The current PRD has 403 unique story objects: 235 `DONE` and **168 non-DONE**. The work-package JSON maps each non-DONE ID exactly once across 14 packages; the package counts sum to 168. No status is changed by this plan.

| PRD status (raw) | Count |
|---|---:|
| `NOT_STARTED` | 73 |
| `IN_PROGRESS` | 22 |
| `IMPLEMENTING` | 15 |
| `TESTING` | 15 |
| `VERIFICATION_PENDING` | 31 |
| `UNVERIFIED` | 8 |
| `BLOCKED` | 4 |

Raw open-story priority labels (not normalized or silently ranked across vocabularies): `CRITICAL` 4, `HIGH` 18, `MEDIUM` 23, `LOW` 2, `P0` 52, `P1` 59, `P2` 9, `P3` 1. This includes 52 `P0` and 59 `P1`; `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, and `P0`–`P3` remain distinct labels in the ledger.

Dependency inventory: 385 direct edges across the PRD, no missing target IDs, 83 open stories with at least one direct non-DONE dependency and 85 without one; a dependency-free story is not thereby ready. The recorded cycle `GAP-002 ↔ GAP-003` remains unresolved. Do not alter either status or reorder that cycle in this plan.

The four current `BLOCKED` stories are `FULL-007`, `FULL-013`, and `FULL-018` (WP-08, D-86/payment boundary) plus `FULL-047` (WP-07, unresolved retention policy). Their status is preserved.

### Package classification counts (non-exclusive)

Tags in the package table below mean: **S** = safety/security/privacy/funds/release-sensitive; **D** = external product/owner/legal/operator decision is needed before full acceptance; **I** = external infrastructure, device, provider, staging, or live operational evidence is needed; **X** = the audit's candidate file map overlaps at least one other package; **R** = not authorized to start in the source package record; **H** = hard hold under D-86.

- **S: 13 packages** (`WP-01`–`WP-12`, `WP-14`); `WP-13` is owner triage of deferred product scope, not live feature implementation.
- **D: 14 packages**; every package has a material owner/policy/authorization decision or scope boundary before closure.
- **I: 12 packages** (`WP-01`–`WP-12`); `WP-13`/`WP-14` are primarily owner/legal decision work, not technical-environment work.
- **X: 11 packages** have at least one cross-package path collision in the recorded file map; `WP-10` has mapped files but no mapped cross-package collision; `WP-13`/`WP-14` have no likely-file list recorded.
- **R: 14 packages**: all JSON entries are `PLANNING_ONLY_NOT_DISPATCHED`, have no assigned person/agent, and set `authorized_to_start` to false. **Ready to start now: 0.**
- **H: 1 package**, `WP-08`; D-86 remains a global boundary even for payment-adjacent work in other packages.

| Package | Stories | PRD status distribution | Raw priority labels (counts) | Tags | Proposed role-only lane | Readiness gate / current boundary |
|---|---:|---|---|---|---|---|
| `WP-01` | 8 | IMPLEMENTING 1, TESTING 4, VERIFICATION_PENDING 3 | P0 4, P1 4 | S, D, I, X, R | Dev A — identity / operator authorization / enforcement | Resolve GAP-002↔GAP-003 cycle; approve trusted training source, reviewer, consent/retention; Emulator + Android/device available. |
| `WP-02` | 13 | NOT_STARTED 7, IN_PROGRESS 1, VERIFICATION_PENDING 4, UNVERIFIED 1 | HIGH 1, P0 3, P1 8, P2 1 | S, D, I, X, R | Dev A — identity / operator authorization / enforcement | Owner-approved least-privilege operator model and named authorization; reconcile FULL-035 with D-87; Emulator/MFA staging. |
| `WP-03` | 3 | NOT_STARTED 2, UNVERIFIED 1 | P1 2, P2 1 | S, D, I, X, R | Dev B — marketplace / directory / support / messaging | Consented local cohort and location/privacy policy; final directory acceptance depends on WP-04 dispatch eligibility (FULL-025). |
| `WP-04` | 16 | NOT_STARTED 9, IN_PROGRESS 2, IMPLEMENTING 4, TESTING 1 | P0 2, P1 14 | S, D, I, X, R | Dev B — marketplace / directory / support / messaging | Resolve no-GPS and current-decision questions; define non-money interface for FULL-001 dependency without enabling payment; Emulator/device pair. |
| `WP-05` | 19 | NOT_STARTED 4, IN_PROGRESS 1, IMPLEMENTING 1, VERIFICATION_PENDING 13 | HIGH 5, P0 2, P1 12 | S, D, I, X, R | Dev A — identity / operator authorization / enforcement | Owner-approved restriction/appeal/expiry/reactivation policy and independent reviewers; do not expand D-88 scope. |
| `WP-06` | 10 | NOT_STARTED 4, IN_PROGRESS 2, VERIFICATION_PENDING 4 | CRITICAL 3, MEDIUM 3, LOW 1, P1 3 | S, D, I, X, R | Dev B — marketplace / directory / support / messaging | Named, trained rota/backups, response/fallback runbook and approved controlled-device/network exercise; SOS is not emergency dispatch. |
| `WP-07` | 10 | NOT_STARTED 4, IMPLEMENTING 4, VERIFICATION_PENDING 1, BLOCKED 1 | LOW 1, P0 1, P1 8 | S, D, I, X, R | Dev C — privacy / platform / release evidence | Qualified owner/legal decision on retention periods/holds/backups; resolve reconciliation_reports conflict before changing sweep behavior. |
| `WP-08` | 36 | NOT_STARTED 17, IN_PROGRESS 3, IMPLEMENTING 3, TESTING 8, VERIFICATION_PENDING 1, UNVERIFIED 1, BLOCKED 3 | CRITICAL 1, HIGH 1, P0 31, P1 1, P2 2 | S, D, I, X, R, H | No developer lane — D-86 hard hold | HARD HOLD under D-86; inventory only. No provider calls, collection verification, custody, refunds, payouts, reconciliation or money movement. |
| `WP-09` | 4 | NOT_STARTED 2, IN_PROGRESS 2 | HIGH 1, MEDIUM 1, P0 2 | S, D, I, X, R | Dev C — privacy / platform / release evidence | Owner-provisioned isolated staging and explicit environment/deploy authorization; verified export, scratch restore and rollback controls. |
| `WP-10` | 4 | NOT_STARTED 4 | P0 1, P1 2, P2 1 | S, D, I, R | Independent QA only — final device/readiness gate | Last gate: WP-01–WP-09 evidence plus safety, messaging and release prerequisites; QA/device acceptance and written owner go/no-go only. |
| `WP-11` | 18 | NOT_STARTED 4, IN_PROGRESS 11, IMPLEMENTING 1, VERIFICATION_PENDING 2 | HIGH 9, MEDIUM 6, P0 2, P2 1 | S, D, I, X, R | Dev C — privacy / platform / release evidence | Owner-approved key/release process; current CI and controlled Emulator/device environments; no credentials or keys handled in this plan. |
| `WP-12` | 8 | NOT_STARTED 2, IMPLEMENTING 1, TESTING 2, VERIFICATION_PENDING 2, UNVERIFIED 1 | MEDIUM 2, P0 1, P1 5 | S, D, I, X, R | Dev B — marketplace / directory / support / messaging | No new provider wiring; any separately approved test of an existing messaging path would require explicit authorization, consent and test numbers; no traffic now. |
| `WP-13` | 13 | NOT_STARTED 12, VERIFICATION_PENDING 1 | HIGH 1, MEDIUM 11, P2 1 | D, R | Product owner only — triage, no feature implementation | Product-owner review of intent, data/privacy, source of truth, UX, tests and explicit priority; not assumed pilot scope. |
| `WP-14` | 6 | NOT_STARTED 2, UNVERIFIED 4 | P0 3, P2 2, P3 1 | S, D, R | Qualified Uganda legal/privacy + product owner — no feature implementation | Qualified Uganda legal/privacy review and product-owner scope decisions; no legal conclusion or publication inferred. |

**Allocation is a proposal, not dispatch or assignment.** The three development lanes cover 40 / 37 / 32 stories by package count, not by effort; no package effort estimate exists, so this is not a workload promise. `WP-08` has no development lane. `WP-10` is an independent QA/device gate only after upstream prerequisites. `WP-13` and `WP-14` are product-owner/legal decision work, not developer tickets. Names, authority, capacity, and start dates are unknown.

**Independent QA/audit role:** a separate fourth agent, not part of Dev A/B/C, independently reviews each change and story evidence packet, reruns authorized tests, checks the exact source/build hash and records limitations. QA may report failures and request a correction through the approved owner; it must not write/fix developer code, edit PRD statuses, or self-accept. It owns test execution/evidence review for `WP-10` only after its gates, not the implementation of that package. No agent is named or dispatched.

## 4. Package acceptance, tests, and evidence required

These are future exit conditions copied/condensed from the audit package definitions, not claims that the tests have been run. Preserve the original story-level criteria and evidence in `PRD_STATUS_INVENTORY_2027-01-02.csv` and the current PRD; a package exit does not itself promote any story.

- **WP-01 — identity, private documents, training, activation (8).** Require Firestore and Storage Rules Emulator behavior for owner/stranger/reviewer, malformed roles, path and file type/size limits, and denied writes; Android compile plus applicant → upload → review → correction → status readback; an owner-approved trusted training/attendance source and auditable server completion writer; activation only after authoritative KYC `APPROVED` and trusted training `COMPLETED`; connected transaction evidence for grant + audit + notification atomicity, failure, and concurrency. Preserve the GAP cycle until separately resolved.
- **WP-02 — operator access and portal (13).** Require an owner-approved access matrix naming roles, capabilities, purpose codes, independent review, environment and provisioning authority; server-callable and Firestore/Storage Emulator boundary tests; an approved operational portal and real authorized-role workflow (a read-only build is not acceptance). Keep Android customer/worker-only unless an explicit new decision changes D-87; reconcile `FULL-035` first.
- **WP-03 — public directory and local supply (3).** Require Android compile/device evidence for authenticated directory, pagination, empty/unavailable states, profile detail and location consent; connected server evidence for published/current eligible workers, consent, freshness and withdrawal; prove Room cache or synthetic IDs cannot stand in for current shared supply. Use only a real consenting local cohort if separately approved.
- **WP-04 — non-money job lifecycle (16).** Require handler/Rules Emulator tests for creation, canonical status and `dispatchEnabled`, eligibility, quote submit/accept races, restrictions, readback, retries and state transitions; Android two-device resident post → eligible worker → quote → acceptance → chat/status/retry; separately record server acknowledgement and Room/outbox persistence, and do not equate either with notification/provider delivery. Resolve no-GPS policy and verify the actual quote/acceptance path without collection, custody, refund, payout, or any money movement. Keep the `FULL-001` cross-package dependency as an interface/authorization blocker; do not bypass it by enabling WP-08.
- **WP-05 — restrictions, appeals, expiry, cases (19).** Require approved capability/duration/appealability/expiry/reactivation policy; Emulator tests for canonical, legacy and malformed records, appeal queries including missing legacy outcome, decision conflicts, expiry and outcomes; device appeal submission/readback and independent operator review; prove appeal/expiry does not silently reactivate a worker. Respect D-88's exact scope.
- **WP-06 — SOS/support and human operations (10).** Require named trained rota, backups, response targets, coverage, escalation owner and no-response fallback; connected SOS/report/support evidence for queue visibility, attribution, delivery state, acknowledgement/resolution, process-death recovery and audit; distinguish provider acceptance, handset delivery and human response. User copy must not imply emergency-service dispatch. Prototype UI is not staffed operations.
- **WP-07 — retention and data rights (10).** Require owner/legal-approved periods, categories, backup treatment and exceptions before changing policy; sweep tests showing each applicable hold outranks expiry (including `reconciliation_reports` and concurrent hold changes); connected Emulator/restore tests for export, protected delivery, correction, deletion blockers, discovery and partial failure. Code defaults are not legal approval.
- **WP-08 — payment-related stories (36).** **Hard hold; no implementation or provider integration.** The only allowed future audit here is read-only confirmation that existing gates remain fail-closed. Any reconsideration is outside this plan and requires a new explicit owner instruction. No request, provider call, collection verification, escrow/fund holding, refund, payout, reconciliation, deployment or money movement. Manual cash-fee handling remains unresolved.
- **WP-09 — staging, backup, restore, rollback (4).** Require owner confirmation that staging exists, is isolated and correctly configured; an explicitly authorized staging deployment and live verification of functions/rules/indexes/storage; scheduled export and retention; scratch targeted restore with counts/IDs/integrity/timing; executed staging rollback across functions/rules/indexes. No production deployment. The package cannot be considered ready from an alias or static config check alone.
- **WP-10 — Android/device/accessibility/pilot gate (4).** QA-only, last: Android compile/unit/instrumentation, signed artifact and device matrix; screen-reader/accessibility findings and disposition; complete consented non-money customer/worker flow including location/no-GPS, offline/retry, support/SOS and notification recovery; written go/no-go by an accountable owner after all identity, supply, deployment, legal, safety and payment-boundary gates. No pilot now.
- **WP-11 — security/reliability/release hardening (18).** Require current-source/CI evidence per linked criterion (historical CI is not current); Security Emulator tests for client writes, App Check/rate limits and job ownership; Android/device evidence for UI, telemetry, localization and Room/Firestore conflicts; approved key-rotation/release process and proof without exposing secret values. No credential access or key rotation in this plan.
- **WP-12 — OTP, notifications, chat, dispatch delivery (8).** Treat this as future validation of the existing messaging path, not a recommendation to add or wire a provider. If a separate owner later authorizes testing, require approved configuration, sender identity, consent and test numbers; Android/device OTP and receipt; backend-to-device push/SMS evidence distinguishing acceptance from delivery for duplicate, timeout, outage, opt-out and retry; chat pagination and notification history/readback across Room/Firestore. No provider integration, call or message is authorized here.
- **WP-13 — future customer/worker backlog (13).** Owner triage each story for intent, privacy/data use, source of truth, Android UX, criteria and tests; record explicit prioritization and whether it is outside pilot scope. No feature implementation or assumption that this backlog is required for pilot.
- **WP-14 — future registration/community/legal/privacy (6).** Require qualified Uganda legal/privacy review and approved policy/evidence; owner decision on deferred/superseded/future notes without changing PRD statuses; map consent/data collection to actual flows/screens. No legal advice, filing, publication or consent collection is inferred.

## 5. Story-by-story coverage ledger (all 168 open IDs)

The ledger below preserves each open story's current PRD status, original priority spelling, direct non-DONE dependencies, and whether key source/inventory fields are populated. The flags measure **recorded metadata only**, not test success: `C` source acceptance criteria; `V` verification requirement; `E` evidence-required field; `F` likely-file mapping; `T` at least one test plan/result field. A missing flag means the inventory row does not supply that detail; it does not prove no implementation/test exists. Long exact criteria, evidence, limitations, and notes remain in the linked CSV/PRD rather than being silently rewritten here.

### WP-01 — Close the worker identity, private-document, trusted-training, and activation evidence chain

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-036` | KYC payload compatibility | `TESTING` | `P1` | — | CFT |
| `FULL-037` | KYC changes-required resubmission | `TESTING` | `P1` | FULL-036 | CFT |
| `FULL-038` | Authoritative training | `IMPLEMENTING` | `P1` | FULL-037 | CFT |
| `FULL-054` | Initial KYC submissions must enter the operator queue | `TESTING` | `P1` | FULL-036 | CFT |
| `FULL-055` | Activation prerequisites and durable grant audit must commit atomically | `TESTING` | `P0` | FULL-037, FULL-038 | CFT |
| `GAP-002` | Worker can submit identity verification from the app | `VERIFICATION_PENDING` | `P0` | GAP-003 | CVF |
| `GAP-003` | Admin KYC approval writes an existing document | `VERIFICATION_PENDING` | `P0` | GAP-002 | CV |
| `SEC-003` | Configure Firebase Storage security rules for private KYC documents | `VERIFICATION_PENDING` | `P0` | — | CVF |

### WP-02 — Approve the operator access model and reconcile the read-only web foundation with required operator workflows

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `ADMIN-001` | Architecture & Spec for Separate Administrative Web Dashboard | `UNVERIFIED` | `P1` | SEC-003 | CVF |
| `FULL-034` | Operator backend | `NOT_STARTED` | `P1` | FULL-009, FULL-031 | CF |
| `FULL-035` | Operator Android workflow | `NOT_STARTED` | `P1` | FULL-034 | CF |
| `GAP-004` | Every money-moving admin callable writes an audit record | `VERIFICATION_PENDING` | `P0` | GAP-005 | CVF |
| `GAP-005` | The admin audit guard detects every gate form | `VERIFICATION_PENDING` | `P0` | — | CVF |
| `GAP-006` | Role-based operator authorization replaces the claim boolean | `VERIFICATION_PENDING` | `P0` | GAP-005 | CVF |
| `GAP-016` | Administrative web dashboard | `NOT_STARTED` | `P2` | GAP-006 | CV |
| `INT-015` | Replace the admin claim boolean with a role-based operator authorization | `NOT_STARTED` | `P1` | — | CV |
| `INT-016` | Audit every read and write of sensitive records | `NOT_STARTED` | `P1` | INT-015 | CV |
| `REM-145` | Operator entries in the drawer are gated by a host boolean, not by a capability check | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `SAFETY-002` | Least-privilege administrative role matrix and purpose-gated sensitive-record access | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-013` | A safety appeal is decided only by an operator holding appeal.decide | `NOT_STARTED` | `P1` | GAP-006 | CVF |
| `SAFETY-014` | An account recovery is decided by a different operator than the one who reviewed it | `NOT_STARTED` | `P1` | GAP-006 | CVF |

### WP-03 — Validate the public provider directory against consented and accurate local supply

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-026` | Real provider directory | `NOT_STARTED` | `P1` | FULL-025 | CF |
| `FULL-027` | Accurate location | `NOT_STARTED` | `P1` | FULL-026 | CF |
| `MAP-003` | Google Maps Fallback for Active-Job Screen (Future) | `UNVERIFIED` | `P2` | — | CVF |

### WP-04 — Prove the non-money job lifecycle across posting, dispatch opt-in, quotes, acceptance, agreement, and status vocabulary

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-021` | Authoritative quotes | `IMPLEMENTING` | `P1` | FULL-001 | CFT |
| `FULL-022` | Quote submission | `IMPLEMENTING` | `P1` | FULL-021 | CFT |
| `FULL-023` | Quote acceptance | `IMPLEMENTING` | `P1` | FULL-022 | CFT |
| `FULL-024` | Job synchronization | `IMPLEMENTING` | `P1` | FULL-023 | CFT |
| `FULL-025` | Dispatch eligibility and pauses | `TESTING` | `P0` | — | CFT |
| `FULL-049` | Cross-system lifecycle integration | `NOT_STARTED` | `P1` | FULL-007, FULL-018, FULL-028, FULL-040, FULL-043, FULL-045, FULL-048 | CF |
| `GAP-025` | Job status vocabulary and dispatchEnabled are consistent end to end | `NOT_STARTED` | `P0` | — | CVF |
| `GAP-026` | Integrate the commission module into the real price path | `IN_PROGRESS` | `P1` | — | CVF |
| `INT-001` | Bring posted jobs into the dispatch status vocabulary | `NOT_STARTED` | `P1` | — | CV |
| `INT-002` | Write the dispatchEnabled opt-in | `NOT_STARTED` | `P1` | INT-001 | CV |
| `INT-003` | Decide the dispatch centre when a job has no coordinates | `NOT_STARTED` | `P1` | INT-001, INT-002 | CV |
| `INT-004` | Prove matching end to end on the emulator | `NOT_STARTED` | `P1` | INT-001, INT-002, INT-003 | CV |
| `INT-005` | Stamp a pricing policy version on every job | `NOT_STARTED` | `P1` | — | CV |
| `INT-006` | Replace the hardcoded 10 percent with resolveFeePolicy | `IN_PROGRESS` | `P1` | INT-005 | CV |
| `INT-007` | Create and accept a versioned job agreement | `NOT_STARTED` | `P1` | INT-001 | CV |
| `INT-010` | Extend the existing consent documents instead of adding a second store | `NOT_STARTED` | `P1` | — | CV |

### WP-05 — Validate enforcement restrictions, appeals, expiry, review separation, and incident/dispute case boundaries

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-030` | Executed secure recovery | `NOT_STARTED` | `P1` | — | CF |
| `FULL-040` | Dispute callable boundary | `IMPLEMENTING` | `P0` | FULL-019, FULL-039 | CFT |
| `GAP-015` | Dispute appeals | `VERIFICATION_PENDING` | `P0` | — | CV |
| `INT-013` | Create enforcement records that gate user capabilities | `NOT_STARTED` | `P1` | — | CV |
| `INT-014` | Merge incident reporting into the existing reports path | `NOT_STARTED` | `P1` | INT-013 | CV |
| `REM-126` | A suspended person can sign up again on the same number and reach the platform | `NOT_STARTED` | `HIGH` | — | CVE |
| `REM-128` | A message inside a job cannot be reported, so harassment in chat has no route to a moderator | `VERIFICATION_PENDING` | `HIGH` | — | CVE |
| `REM-144` | A dispute has no human-readable reference, so 'quote your reference' is impossible | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `SAFETY-001` | Versioned, rule-based commission policy that refuses rather than clamps | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-003` | Graduated enforcement with appeals and no record deletion | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-004` | Consent ledger with content-addressed legal documents and withdrawal | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-005` | Versioned job agreement with immutable originals and refused stale amendments | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-006` | Location privacy: exact GPS is default-deny and the public card is an allow-list | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-007` | Dispute lifecycle that freezes settlement and separates the decider from the appeal | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-008` | Cancellation policy for the seven brief cases with no invented penalty percentage | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-010` | Review moderation that repairs the reputation aggregate and refuses conflict-of-interest moderation | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SAFETY-011` | Tamper-evident audit trail for reading another person's private data | `VERIFICATION_PENDING` | `P1` | — | CVF |
| `SCN-003` | A worker becomes incapacitated during an active job | `VERIFICATION_PENDING` | `HIGH` | — | CVE |
| `SCN-008` | Someone impersonates customer support | `VERIFICATION_PENDING` | `HIGH` | — | CVE |

### WP-06 — Prove incident/SOS escalation and establish real support staffing, response ownership, and fallback operations

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-031` | Incapacity operator lifecycle | `NOT_STARTED` | `P1` | FULL-019 | CF |
| `FULL-032` | Incapacity reference recovery | `NOT_STARTED` | `P1` | FULL-031 | CF |
| `FULL-033` | Incapacity timer clocks | `NOT_STARTED` | `P1` | FULL-031 | CF |
| `REM-034` | Implement real SOS dispatch | `VERIFICATION_PENDING` | `CRITICAL` | REM-011 | CVEF |
| `REM-035` | Add server push and escalation | `VERIFICATION_PENDING` | `CRITICAL` | REM-034 | CVEF |
| `REM-038` | Add SOS throttling, dedup and admin audit | `VERIFICATION_PENDING` | `MEDIUM` | REM-034 | CVEF |
| `REM-040` | Make admin escalation reachable | `VERIFICATION_PENDING` | `MEDIUM` | REM-035 | CVEF |
| `REM-082` | The operator desk cannot see an SOS raised on someone else's phone | `IN_PROGRESS` | `CRITICAL` | — | CVEF |
| `REM-131` | Onboarding has no appointment step, so a worker who needs help must find a person | `NOT_STARTED` | `LOW` | — | CVE |
| `REM-132` | There is no general support ticket, so an ordinary account question has no home | `IN_PROGRESS` | `MEDIUM` | — | CVEF |

### WP-07 — Resolve the retention-policy conflict and verify data-rights/hold behavior against approved policy

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-042` | Complete data export | `IMPLEMENTING` | `P1` | FULL-029 | CFT |
| `FULL-043` | Recoverable export delivery | `IMPLEMENTING` | `P1` | FULL-042 | CFT |
| `FULL-044` | Deletion blockers | `IMPLEMENTING` | `P0` | FULL-019, FULL-039 | CFT |
| `FULL-045` | Server-discovered deletion | `NOT_STARTED` | `P1` | FULL-044 | CF |
| `FULL-046` | Retention starvation | `IMPLEMENTING` | `P1` | — | CFT |
| `FULL-047` | Single retention policy | `BLOCKED` | `P1` | FULL-045, FULL-046 | CF |
| `INT-011` | Teach the retention sweep about legal holds | `NOT_STARTED` | `P1` | — | CV |
| `INT-012` | Implement the data correction right | `NOT_STARTED` | `P1` | — | CV |
| `REM-137` | Account deletion explains what is kept but not why, so the policy reads as an evasion | `NOT_STARTED` | `LOW` | — | CVE |
| `SAFETY-012` | Retention by category with legal holds that outrank every expiry | `VERIFICATION_PENDING` | `P1` | — | CVF |

### WP-08 — Keep payment-related backlog gated; do not execute provider, collection, custody, refund, payout, or money work

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-001` | Canonical payment contracts | `IMPLEMENTING` | `P0` | — | CFT |
| `FULL-002` | Collection initiation | `NOT_STARTED` | `P0` | FULL-001, FULL-021 | CF |
| `FULL-003` | Collection reservation | `IMPLEMENTING` | `P0` | FULL-001 | CFT |
| `FULL-004` | Collection verification | `NOT_STARTED` | `P0` | FULL-001, FULL-003 | CF |
| `FULL-005` | Atomic collection escrow application | `NOT_STARTED` | `P0` | FULL-004 | CF |
| `FULL-006` | Collection failure recovery | `NOT_STARTED` | `P0` | FULL-003, FULL-005 | CF |
| `FULL-007` | Real MoMo verification | `BLOCKED` | `P0` | FULL-002, FULL-004, FULL-005, FULL-006 | CF |
| `FULL-008` | Automatic reconciliation | `NOT_STARTED` | `P0` | FULL-001, FULL-006 | CF |
| `FULL-009` | Manual reconciliation | `NOT_STARTED` | `P0` | FULL-008 | CF |
| `FULL-010` | Refund eligibility | `TESTING` | `P0` | FULL-001, FULL-005 | CFT |
| `FULL-011` | Refund idempotency | `NOT_STARTED` | `P0` | FULL-010 | CF |
| `FULL-012` | Refund execution | `NOT_STARTED` | `P0` | FULL-011 | CF |
| `FULL-013` | Refund status verification | `BLOCKED` | `P0` | FULL-012 | CFT |
| `FULL-014` | Refund recovery | `NOT_STARTED` | `P0` | FULL-013 | CF |
| `FULL-015` | Atomic refund effects | `NOT_STARTED` | `P0` | FULL-014 | CF |
| `FULL-016` | Payout execution | `NOT_STARTED` | `P0` | FULL-001, FULL-020 | CF |
| `FULL-017` | Payout recovery | `NOT_STARTED` | `P0` | FULL-016 | CF |
| `FULL-018` | Material advances | `BLOCKED` | `P0` | FULL-016, FULL-017 | CF |
| `FULL-019` | Atomic dispute settlement | `NOT_STARTED` | `P0` | FULL-010, FULL-016 | CF |
| `FULL-020` | Financial ledger | `NOT_STARTED` | `P0` | FULL-001, FULL-005, FULL-015 | CF |
| `FULL-051` | Settlement push must not invent escrow application | `TESTING` | `P0` | FULL-001 | CFT |
| `FULL-056` | Collection evidence must reject fractional decimals before numeric conversion | `TESTING` | `P0` | FULL-001 | CFT |
| `FULL-057` | New collection success must carry an exact provider job reference | `TESTING` | `P0` | FULL-001 | CFT |
| `FULL-058` | Collection lookup must reject ambiguous and malformed identities | `TESTING` | `P0` | FULL-001 | CFT |
| `FULL-059` | Confirmation must retain the authorized server snapshot | `TESTING` | `P0` | FULL-001 | CFT |
| `FULL-060` | Malformed or unknown collection state cannot certify success or enter verification | `TESTING` | `P0` | FULL-001 | CFT |
| `FULL-061` | Stored currency coercion cannot manufacture monetary success evidence | `TESTING` | `P0` | FULL-001 | CFT |
| `GAP-009` | Prohibited services policy | `IN_PROGRESS` | `P0` | — | CV |
| `GAP-011` | Payment receipts | `IMPLEMENTING` | `P0` | — | CV |
| `GAP-021` | MTN MoMo sandbox verification | `NOT_STARTED` | `P0` | — | CV |
| `GAP-022` | Escrow legal characterisation | `NOT_STARTED` | `P0` | — | CV |
| `INT-009` | Apply the cancellation policy through the existing refund path | `NOT_STARTED` | `P1` | — | CV |
| `PAY-005` | Job Payment Fees & Platform Deductions | `IN_PROGRESS` | `P2` | — | CV |
| `REG-001` | First-Time Worker Registration Fee (Future) | `UNVERIFIED` | `P2` | — | C |
| `REM-027` | Implement refunds | `IN_PROGRESS` | `CRITICAL` | — | CVEF |
| `REM-047` | Move money to integer minor units | `VERIFICATION_PENDING` | `HIGH` | — | CVEF |

### WP-09 — Verify staged deployment isolation, backup/export provision, targeted restore and rollback drills before release

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `GAP-001` | Deploy rules, indexes and functions to a real Firebase project | `NOT_STARTED` | `P0` | GAP-021 | CVF |
| `GAP-018` | Release signing and Play artifact | `NOT_STARTED` | `P0` | — | CV |
| `REM-007` | Restore release signing and hardening | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `REM-009` | Add predeploy, staging and rollback | `IN_PROGRESS` | `MEDIUM` | — | CVEF |

### WP-10 — Run Android/device accessibility and supervised pilot acceptance only after upstream gates pass

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-048` | Meaningful Android instrumentation | `NOT_STARTED` | `P1` | FULL-024, FULL-029, FULL-035, FULL-038 | CF |
| `FULL-050` | Final readiness verification | `NOT_STARTED` | `P1` | FULL-041, FULL-047, FULL-049 | CF |
| `GAP-019` | Supervised end-to-end pilot on real devices | `NOT_STARTED` | `P0` | GAP-001, GAP-002, GAP-003, INT-001, INT-002 | CV |
| `GAP-020` | Accessibility pass with a screen reader | `NOT_STARTED` | `P2` | — | CV |

### WP-11 — Close cross-cutting security, release-hardening, dependency, data-integrity, telemetry and reliability evidence

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `FULL-039` | Client-write security audit | `IMPLEMENTING` | `P0` | FULL-036 | CFT |
| `FULL-041` | Authentication audit | `NOT_STARTED` | `P0` | FULL-030, FULL-039 | CF |
| `GAP-017` | Crash and ANR telemetry | `NOT_STARTED` | `P2` | GAP-023 | CV |
| `REM-003` | Split god classes and establish module boundaries | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `REM-008` | Remediate vulnerable and mismatched dependencies | `IN_PROGRESS` | `MEDIUM` | — | CVEF |
| `REM-011` | Remove and rotate the committed SMS/OTP key | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `REM-014` | Bind Storage writes to stored job ownership | `VERIFICATION_PENDING` | `HIGH` | — | CVEF |
| `REM-017` | Enforce App Check and rate limits | `IN_PROGRESS` | `HIGH` | REM-011 | CVEF |
| `REM-049` | Bound and index list reads | `VERIFICATION_PENDING` | `MEDIUM` | — | CVEF |
| `REM-053` | Add provider contract tests and a real Maps key | `IN_PROGRESS` | `MEDIUM` | — | CVEF |
| `REM-056` | Fix typography and add localisation | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `REM-057` | Standardise money and error presentation | `IN_PROGRESS` | `MEDIUM` | REM-056 | CVEF |
| `REM-058` | Add UI test hooks and screenshot tests | `IN_PROGRESS` | `MEDIUM` | — | CVEF |
| `REM-059` | Add crash, ANR and performance telemetry | `IN_PROGRESS` | `HIGH` | REM-007 | CVEF |
| `REM-063` | Add retries, circuit breaking and SLOs | `IN_PROGRESS` | `MEDIUM` | REM-059 | CVEF |
| `REM-065` | Add coverage and critical-path E2E | `IN_PROGRESS` | `HIGH` | — | CVEF |
| `REM-129` | Room-to-Firestore sync has no conflict test, so the offline merge is asserted only by inspection | `NOT_STARTED` | `HIGH` | — | CVE |
| `REM-133` | An old app build can call the backend forever, so a breaking change has no floor | `NOT_STARTED` | `HIGH` | — | CVE |

### WP-12 — Validate authentication messaging, notifications, chat and dispatch-window delivery on real devices

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `AT-004` | End-to-end Africa's Talking OTP Authentication Flow Testing | `UNVERIFIED` | `P1` | — | CVF |
| `FULL-028` | Durable notifications | `NOT_STARTED` | `P1` | FULL-024 | CF |
| `FULL-029` | Reliable chat and pagination | `IMPLEMENTING` | `P1` | — | CFT |
| `FULL-052` | Canonical job statuses must reach SMS delivery | `TESTING` | `P1` | FULL-025 | CFT |
| `FULL-053` | SMS fallback must fit the authoritative dispatch window | `TESTING` | `P1` | FULL-025, FULL-028 | CFT |
| `MSG-001` | Migrate SMS and OTP to UgaText with a provider-independent layer and offline-worker alerts | `VERIFICATION_PENDING` | `P0` | — | — |
| `REM-061` | Replace polling with push where possible | `VERIFICATION_PENDING` | `MEDIUM` | REM-035 | CVEF |
| `REM-130` | Notifications are fire-and-forget: no history and no outbox, so a lost message is invisible | `NOT_STARTED` | `MEDIUM` | — | CVE |

### WP-13 — Review and prioritize the remaining customer/worker product backlog separately from pilot acceptance

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `GAP-013` | Provider response to a review | `NOT_STARTED` | `P2` | — | CV |
| `REM-124` | The job machine has no PAUSED state, so a resident who needs to stop for a day must cancel | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-125` | A worker cannot record unavailability, so dispatch keeps offering work they cannot take | `VERIFICATION_PENDING` | `MEDIUM` | — | CVE |
| `REM-127` | Reviews run worker-to-resident only, so a resident's behaviour is unrated | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-134` | Product analytics has no trusted source, so any dashboard would read client telemetry | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-135` | The bug report cannot carry a screenshot, so a display defect must be described in words | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-136` | A job cannot be booked for a future date, so every job is implicitly 'now' | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-138` | A profession and a service are the same object, so a plumber cannot be one thing offering three | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-139` | The service catalogue is compiled Kotlin, so adding a category needs a Play release | `NOT_STARTED` | `HIGH` | — | CVE |
| `REM-140` | A service has no location limits, so a service that cannot travel is offered nationally | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-141` | There is no way to save a worker or rehire one, so repeat work starts from search | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-142` | There are no referral codes, so word of mouth is untracked and unrewarded | `NOT_STARTED` | `MEDIUM` | — | CVE |
| `REM-143` | A worker cannot see their own performance, so the score exists only as a surprise | `NOT_STARTED` | `MEDIUM` | — | CVE |

### WP-14 — Resolve future registration, community, identity-note and Uganda legal/privacy decisions before implementation

| Story ID | Title | Current PRD status | Raw priority | Direct non-DONE deps | Inventory fields present |
|---|---|---|---|---|---|
| `AUTH-012` | Preserve Existing Authentication/Onboarding Requirements (Future Note) | `UNVERIFIED` | `P0` | — | C |
| `COMM-002` | Community Feature Removal (Future) | `UNVERIFIED` | `P3` | — | CV |
| `GAP-023` | DPIA and data-collector registration | `NOT_STARTED` | `P0` | — | CV |
| `GAP-024` | Published, lawyer-reviewed Terms and Privacy Notice | `NOT_STARTED` | `P0` | GAP-023 | CV |
| `LEGAL-001` | Liability Disclaimer (Future) | `UNVERIFIED` | `P2` | — | C |
| `REG-004` | Worker Profile Photo (Future) | `UNVERIFIED` | `P2` | — | CV |

## 6. Dependency gates and conservative integration order

The complete direct dependency field is in the ledger and source inventory. High-impact chains to respect:

- KYC/training: `FULL-036 → FULL-037 → FULL-038 → FULL-055`; `FULL-054` follows `FULL-036`. `GAP-002 ↔ GAP-003` is still a cycle; do not choose a side or rewrite statuses without owner decision.
- Operator: `SEC-003` (WP-01) gates `ADMIN-001`; `INT-015 → INT-016`; `GAP-005` gates `GAP-004`/`GAP-006`, and `GAP-006` gates `GAP-016`/appeal/recovery roles. `FULL-034 → FULL-035` conflicts with D-87's Android direction and also depends on other open work.
- Marketplace: `FULL-001` (WP-08) → `FULL-021 → FULL-022 → FULL-023 → FULL-024`; dispatch chain `INT-001 → INT-002 → INT-003 → INT-004`; pricing version chain `INT-005 → INT-006`; `FULL-025` (WP-04) gates the directory chain `FULL-026 → FULL-027` (WP-03). Resolve `FULL-001` as a non-money interface/decision dependency or leave dependent acceptance blocked; never implement the payment package to unblock it under D-86.
- Safety/operations: `FULL-019` (payment/dispute boundary) gates `FULL-031 → FULL-032/FULL-033`; `REM-011` gates `REM-034 → REM-035 → REM-040`; `REM-038` also depends on `REM-034`. Do not expand financial settlement actions into the safety lane.
- Retention/data rights: `FULL-029` (WP-12) gates `FULL-042 → FULL-043`; `FULL-019` plus `FULL-039` gates `FULL-044 → FULL-045 → FULL-047` (with `FULL-046` also required). Resolve legal policy before any destructive/sweep behavior.
- Infrastructure/pilot: `GAP-001` (WP-09) depends on `GAP-021` (WP-08), currently incompatible with D-86 unless separately re-scoped and authorized; `GAP-019` (WP-10) depends on `GAP-001`, the KYC cycle, and dispatch prerequisites. `FULL-050` depends on `FULL-041`, `FULL-047`, and `FULL-049`.
- Messaging: `FULL-028` depends on `FULL-024`; `FULL-052` on `FULL-025`; `FULL-053` on `FULL-025` and `FULL-028`; `REM-061` on `REM-035`.

**Proposed sequence after separate approval (not a schedule):**

1. Confirm audit date/hash/branch provenance, decision owners, scope, and that this plan is approved as a planning baseline. Resolve decision questions without changing statuses in this document.
2. Obtain approved test data, Rules/Storage/handler Emulator, Android/JDK/device pair, and owner-authorized isolated staging/backup plan. Do not deploy or contact users/providers.
3. Prepare cross-cutting test/security baseline work from `WP-11` only where its story dependencies permit; close the KYC/Storage/training evidence chain (`WP-01`), then operator authorization design/connected workflow (`WP-02`) only after D-87 and named-role decisions. Complete dependent `WP-11` stories (including `FULL-039`/`FULL-041`) only after their prerequisites. Independent QA verifies each acceptance packet.
4. Resolve enforcement/appeal policy and staffed safety/support ownership (`WP-05`, `WP-06`) before any real enforcement, SOS, appeal or operator action.
5. Prove the non-money job lifecycle (`WP-04`), with no-GPS and quote/acceptance decisions explicit; complete directory flow/supply acceptance (`WP-03`) only with a consenting cohort and after its `FULL-025` dependency. Shared-code work remains serialized.
6. Validate messaging/device behavior (`WP-12`) after the marketplace/support prerequisites and only with separate provider authorization. No actual SMS/OTP/FCM traffic by default.
7. Resolve retention/legal holds before changing policy (`WP-07`); validate staging/backup/restore/rollback (`WP-09`) before any later release review. WP-09's deploy/restore actions require their own explicit owner authorization.
8. Run `WP-10` only as independent final QA/readiness after all upstream evidence and written owner go/no-go. Keep `WP-08` hard-held; conduct `WP-13`/`WP-14` as owner/legal decisions, not code tasks.

No parallel package implementation is recommended unless Arena explicitly confirms isolated execution and the user approves it. Even with isolation, a single serial owner is required for each shared file/config/policy boundary and an integration owner must review sequentially. With isolation unconfirmed, default to sequential implementation on the current branch only; do not create or switch branches in this session.

## 7. Collision controls and evidence custody

The audit's likely-file map is populated for 111 of 168 stories; 57 rows have an empty/missing file list. It records 210 unique path entries, 23 cross-package path names, and 21 distinct package-pair overlaps. Treat this as a collision warning, not a complete ownership map.

**Candidate file surfaces recorded in the audit CSV (most-referenced entries only; not an exhaustive edit list):**

| Package | Candidate paths / surfaces |
|---|---|
| `WP-01` | `functions/src/index.ts` (6)<br>`app/src/main/java/com/example/data/remote/FirebaseService.kt` (5)<br>`app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` (4)<br>`functions/src/kycSubmission.ts` (3)<br>`app/src/main/java/com/example/data/remote/CallableContracts.kt` (3)<br>`app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` (2) |
| `WP-02` | `functions/src/index.ts` (7)<br>`functions/src/adminRoles.ts` (3)<br>`functions/test/adminRoles.test.mjs` (2)<br>`firestore.rules` (2)<br>`rules-test/firestore.rules.test.mjs` (2)<br>`app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` (2) |
| `WP-03` | `app/src/main/java/com/example/ui/screens/ActiveJobScreen.kt (to be created)` (1)<br>`app/src/main/java/com/example/ui/components/InteractiveMapView.kt (to be guarded)` (1)<br>`app/src/main/AndroidManifest.xml (manifestPlaceholders for MAPS_API_KEY)` (1)<br>`app/build.gradle.kts (no new Maps dep — already present via MAP-001)` (1)<br>`.env / .env.example (MAPS_API_KEY placeholder)` (1)<br>`app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` (1) |
| `WP-04` | `functions/src/index.ts` (4)<br>`app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` (2)<br>`app/src/main/java/com/example/util/JobStatusVocabulary.kt` (1)<br>`firestore.rules` (1)<br>`functions/src/pricing.ts` (1)<br>`functions/src/commission.ts` (1) |
| `WP-05` | `functions/src/index.ts` (3)<br>`functions/src/disputeWorkflow.ts` (2)<br>`functions/test/disputeWorkflow.test.mjs` (2)<br>`functions/test/callables/disputeClientBoundaryFlow.test.mjs` (2)<br>`functions/test/handlers.emulator.mjs` (2)<br>`app/src/main/java/com/example/data/remote/DisputeFilingReceipt.kt` (2) |
| `WP-06` | `functions/src/index.ts` (5)<br>`functions/src/workerIncapacity.ts` (3)<br>`firestore.rules` (2)<br>`app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` (2)<br>`SmsNotificationService.kt` (1)<br>`SkillsExchangeRepository.kt` (1) |
| `WP-07` | `functions/src/index.ts` (5)<br>`functions/test/handlers.emulator.mjs` (3)<br>`functions/src/dataRights.ts` (2)<br>`functions/src/subjectExport.ts` (2)<br>`functions/test/subjectExport.test.mjs` (2)<br>`functions/test/callables/subjectExportFlow.test.mjs` (2) |
| `WP-08` | `functions/src/index.ts` (17)<br>`functions/src/momoConfirmation.ts` (6)<br>`functions/test/momoConfirmation.test.mjs` (4)<br>`functions/test/handlers.emulator.mjs` (3)<br>`SkillsExchangeRepository.kt` (1)<br>`firestore.rules` (1) |
| `WP-09` | `app/build.gradle.kts` (2)<br>`firebase.json` (2)<br>`.firebaserc` (2)<br>`.gitignore` (1)<br>`repository root` (1)<br>`.github/workflows/deploy.yml` (1) |
| `WP-10` | `app/src/androidTest/java/com/example/ExampleInstrumentedTest.kt` (1)<br>`AGENT_STATE.md` (1) |
| `WP-11` | `app/build.gradle.kts` (5)<br>`functions/src/index.ts` (4)<br>`SkillsExchangeViewModel.kt` (3)<br>`FirebaseService.kt` (2)<br>`ui/screens` (2)<br>`ui/components` (2) |
| `WP-12` | `functions/src/index.ts` (3)<br>`app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` (2)<br>`functions/src/messaging/notificationPolicy.ts` (2)<br>`functions/test/callables/dispatchContactDelivery.test.mjs` (2)<br>`app/src/main/java/com/example/ui/screens/OnboardingScreen.kt` (1)<br>`app/src/main/java/com/example/data/remote/AfricaTalkingService.kt` (1) |
| `WP-13` | No likely-file list recorded; do not infer paths. |
| `WP-14` | No likely-file list recorded; do not infer paths. |

Highest fan-in recorded: `functions/src/index.ts` (9 packages), `FirebaseService.kt` (8), `firestore.rules` (7), `SkillsExchangeViewModel.kt` (6), `SkillsExchangeRepository.kt` (5), `MainScreen.kt` (5), `functions/test/handlers.emulator.mjs` (5), and `rules-test/firestore.rules.test.mjs` (5). `WP-13`/`WP-14` have no likely-file paths recorded; do not invent them.
**Future change controls, only after authorization:** declare exact story IDs and allowed files before work; one editor/owner at a time for `prd.json`, shared callable/schema contracts, `functions/src/index.ts`, `firestore.rules`, `storage.rules`, enforcement/identity/retention/payment policy modules, `firestore.indexes.json`, common environment/Gradle/Firebase configuration, and shared test harnesses; prohibit overlapping writes; review each patch against current base and preserve unrelated dirty work; require the independent QA agent to reproduce tests/evidence from a hash-bound snapshot. Do not place credentials, identity documents, private user records, phone numbers, or live provider material in the plan/reports.

Evidence must be labeled by class: source inspection, local unit/callable test, CI artifact, Rules/handler Emulator, Android compile/JVM/instrumentation, device run, staging/deployment, provider acceptance, handset delivery, named human response, or field observation. These classes are not interchangeable. Passing a fake test or source guard does not prove a live workflow.

## 8. Blockers and inconsistencies to resolve, not silently repair

| Finding | Why it matters / plan treatment |
|---|---|
| Audit files are dated 2027-01-02, after the current session date 2026-11-24. | Confirm provenance and intended target snapshot. Do not treat future-dated test/deployment events as independently verified. |
| Branch note says base `3a406829…`; local merge-base against `main` is `6180d907…`. | Reconcile the integration base before any agent work; do not rebase or switch branches under this plan. |
| `prd.json` top-level `completed_stories` has 113 IDs, while 235 story objects are `DONE`; 131 `DONE` IDs are omitted and 9 non-DONE IDs are included. | Use each story object's current `status` and the audit CSV/JSON as coverage sources; do not repair the list or infer completion. |
| `GAP-002` and `GAP-003` are `VERIFICATION_PENDING` and depend on each other, while other records call portions of the KYC chain wired/closed. | `REM-101` explicitly does not prove real Firebase behavior; audit notes also lack Android and Firestore/Storage Emulator proof. Keep both statuses and the cycle unresolved pending owner-approved ordering and evidence. |
| `AGENT_STATE.md` opening checkout snapshot says HEAD `3a406829…` and reports 225 modified/deleted plus 610 untracked paths; current recorded checkout is HEAD `6bb7113e…` with a different dirty set. | Treat that opening as stale historical context; do not use it to overwrite or clean current work. |
| Older PRD principles/Phase 11 language describes escrow/payment, while D-86 defers provider, custody, collection verification, refunds and payouts. | D-86 controls; do not rewrite old text or enable a path from it. |
| `WP-02` contains `FULL-035` Android operator workflow although D-87 keeps Android customer/worker-only. | Owner must reconcile scope before implementation; default is no Android operator surface. |
| D-87 selects a separate web direction but leaves architecture, access model and named operator authorization outstanding. | Do not treat dashboard build/prototype as an operational portal or provision anyone. |
| Retention source declares a 400-day `reconciliation_reports` purge and a 2,555-day financial-hold entry, while the scheduled sweep does not consume the declarative hold. | Legal/privacy owner must decide the authoritative model; do not select a duration or change sweep behavior in code. |
| `FULL-001` in WP-08 is an open dependency for quote work in WP-04; `GAP-001` deployment depends on `GAP-021` (WP-08). | Keep WP-04 strictly non-money and WP-09 undeployed until an approved non-money seam or separate owner authorization resolves the dependency; do not bypass D-86. |
| Raw priority vocabulary is mixed (`CRITICAL`/`HIGH`/`MEDIUM`/`LOW` and `P0`–`P3`); source acceptance/test/file fields are absent for some rows. | Retain the exact labels; use owner decisions and dependency/safety gates, not a fabricated normalized rank. Missing evidence/file metadata is unknown, not evidence of no tests or no files. |
| Audit test results ran on a dirty tree and were not freshly rerun here; local Emulator/Android tooling and external/field evidence were absent. | Do not use aggregate pass counts to promote stories or authorize a pilot; obtain fresh hash-bound CI, Emulator and device evidence later. |

Additional record coverage: the audit CSV supplies source acceptance criteria for 167/168 open stories, verification requirements for 103/168, evidence-required fields for 47/168, likely-file lists for 111/168, and recorded test results for 30/168. These figures describe the records, not the true state of all tests. Package-level exit evidence above must be supplemented by each story's own acceptance criteria and external evidence. `SAFETY-012`, `INT-011`, `FULL-046`, and blocked `FULL-047` remain the retention decision/test chain; D-88 is limited to the exact dispatch gate and is not a universal directory/referral/district-SMS restriction rule.

## 9. Approval questions and immediate next action

1. Is this document approved **as a planning baseline only**, with no implementation/dispatch authority implied?
2. Is the 2027-01-02 audit snapshot/hash the authoritative target despite the current session date and base mismatch? If not, which snapshot should govern a later plan?
3. Has Arena explicitly confirmed isolated concurrent worktrees for three developers and a separate QA agent? It is **not confirmed here**; if not, accept the sequential default.
4. Who has authority to approve the training source/reviewer, operator roles and named operators, enforcement/appeal/reactivation policy, support rota, local cohort/location consent, retention periods/holds, and provider test setup? These owners are currently unknown.
5. Which exact package/story IDs, if any, may become the first implementation slice after those gates? None is start-authorized by this plan; raw `P0`/`P1` alone is not sufficient.

**Immediate next action:** user reviews this one document and either approves it as planning-only or requests revisions. If approved, the next activity remains a read-only owner/provenance/environment preflight; actual implementation requires a separate explicit authorization after its applicable decisions and isolation constraints are resolved. Until then: **stop; do not dispatch or implement.**
