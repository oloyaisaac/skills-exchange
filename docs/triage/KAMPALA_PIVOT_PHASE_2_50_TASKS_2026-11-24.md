# Kampala Pivot Phase 2 — 50-task execution tracker

- **Snapshot date:** 2026-11-24 (UTC)
- **Target dates:** essential implementation 2027-02-22; controlled pilot 2027-03-22
- **Decision:** Kampala remains **NO-GO on available evidence**. This tracker does not change that decision.

## Scope and duplication check

This is an execution/readiness work register for `KP2-001` through `KP2-050`, **not 50 new product requirements**. It creates no PRD story IDs and does not change `prd.json`, `requirement_file.md`, existing story status/history, payment policy, or pilot gates. Every task maps to existing PRD story IDs where relevant; tasks with operational-only scope say so in the structured records. Existing PRD work is not counted complete merely because it is referenced here.

Before creating the records, the checkout was searched for `KP2-001..KP2-050` and related trackers were read:

- `docs/verification/ADMIN_DASHBOARD_50_TASKS.md` is an existing 50-task **admin-dashboard** tracker (its IDs are `01..50`, not `KP2-*`); it is a different scope and remains unchanged.
- `docs/triage/KAMPALA_PILOT_EXECUTION_TRACKER_2026-11-24.md` indexes the current non-DONE PRD stories; it is not replaced. It already overlaps several Phase 2 execution themes, so KP2 records trace to those existing IDs instead of duplicating product stories.
- `docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md` records the current NO-GO boundary and missing evidence; it is not overwritten.
- Existing role, rules, privacy and retention evidence was inspected in `docs/security/SEC_010_RULES_VERIFICATION.md`, `SEC_010_CAPABILITY_MAPPING.md`, `SEC_010_MIGRATION_READINESS.md`, `GAP_006_AUTHORIZATION_SPEC.md`, `ADMIN_ROLE_PROVISIONING.md`, and `CLIENT_WRITE_AUDIT.md`.
- No new decision was made for payment integration, escrow, holding funds, automated collection verification, refunds, payouts, service selection, geographic coverage, staffing, or legal/privacy approval.

The canonical task records and required per-task fields are in [`KAMPALA_PIVOT_PHASE_2_50_TASKS_2026-11-24.json`](KAMPALA_PIVOT_PHASE_2_50_TASKS_2026-11-24.json). That file includes description, priority, category, dependencies, PRD references, acceptance criteria, files, test requirements, evidence, status, commit SHA, blockers and next action for every task.

## Recalculated PRD snapshot

Recalculated directly from `prd.json` in this checkout (403 story objects; unique IDs checked):

| Measure | Current result |
|---|---:|
| Unique story objects | 403 |
| `DONE` | 235 |
| Non-`DONE` | 168 |
| Incomplete P0 / P1 | 52 / 59 |
| Incomplete P2 / P3 | 9 / 1 |
| Incomplete HIGH / MEDIUM / CRITICAL / LOW | 18 / 23 / 4 / 2 |
| `completed_stories` array IDs | 113 unique (does not reconcile with 235 story objects marked `DONE`) |
| Dependency cycle | `GAP-002 → GAP-003 → GAP-002` |

Relevant current story statuses: `GAP-010` and `SEC-010` are `DONE`; `SEC-003`, `SAFETY-011`, `GAP-002`, `GAP-003`, and `GAP-015` are `VERIFICATION_PENDING`; `GAP-019` and `GAP-018` are `NOT_STARTED`. These are PRD planning statuses, not new acceptance evidence. No PRD statuses were changed.

## Execution status (this snapshot)

| Status | Count |
|---|---:|
| NOT_STARTED | 44 |
| IN_PROGRESS | 3 |
| TESTING | 3 |
| DONE | 0 |
| BLOCKED | 0 |
| OWNER_APPROVAL_REQUIRED | 0 |
| DEFERRED | 0 |
| **Total** | **50** |

`KP2-001`, `KP2-002`, and `KP2-004` are in TESTING; `KP2-003`, `KP2-006`, and `KP2-008` are IN_PROGRESS. No task is marked DONE. For KP2-001, the focused role/parity suites passed 41/41, Functions build/lint passed, the full Functions suite passed 3,099/3,099, and the rules static guards passed; its Firestore Emulator actor case is written but was not executed. KP2-002's source-backed path inventory is published at `docs/security/KYC_DIRECT_ACCESS_INVENTORY_2026-11-24.md`; citation/Markdown checks and the Functions build, lint, and full suite (3,104/3,104) passed at the initial snapshot. Trade-licence atomicity focused tests passed 17/17, including injected audit failure and concurrent decisions, using FakeFirestore. Firestore/Storage Emulator actor suites and the owner/privacy disposition of the documented direct-read and retention gaps remain pending. Emulator, production, Android-device, operator, legal, financial, staffing, cohort, and pilot evidence must not be inferred from source inspection or FakeFirestore tests. Kampala remains NO-GO on available evidence.

### KP2-003 follow-up — 2026-12-29

KP2-003 remains **IN_PROGRESS**. The legacy queue now requires `verification.review`, records a fixed-purpose `admin_verification_queue` grant fail-closed, and returns a nine-field row allowlist with raw document paths and unused per-row metadata omitted. Focused Functions tests passed 74/74; build/lint and the audit-classification guard passed; the full Functions suite passed 3,111/3,111 including `test:fresh`. The inventory records that the Android service drops top-level `riskFlags`, the native queue sheet has no production call site, and REM-039's verification/status notes conflict. The risk-flag consumer, independent owner/privacy/product review, Emulator evidence, and Android build/device evidence remain unresolved. No self-review or case-assignment policy was invented and no PRD story status changed.

## Repository and verification boundary

- Current branch: `arena/15535ed2-skills-exchange`; actual local HEAD at initial snapshot: `9768379669c731175c20700c9840d171581de62f`.
- `origin/main` at initial snapshot: `a8dc8fa67c9138657c903196462da00701a29361`; local HEAD is three commits behind and is an ancestor of that main merge commit.
- At initial inspection, the worktree had exactly the two previously reported, unstaged security changes (`functions/src/index.ts` and `functions/test/callables/adminSurfaceCapabilities.test.mjs`). Their exact diffs were inspected and preserved before any new file was created; they remain unstaged and uncommitted.
- This cycle added the Phase 2 tracker files, `docs/security/TRADE_LICENCE_ACCESS_POLICY.md`, the trade-licence rules helper, static parity/matrix tests, and a Firestore Emulator regression case. No PRD or existing tracker was overwritten.
- GitHub CLI currently reports PR #290 **MERGED** and no open PR for this head, despite the Arena branch note saying `pr_open`. No PR operation was performed; PR #289 was not modified.
- `java`, `firebase`, and `adb` are absent from PATH; `JAVA_HOME` is unset and no Firestore Emulator JAR was found. This is a verified local-tooling blocker, not an emulator result. No emulator or production verification is claimed.
- A commit is intentionally not recorded until a safe current-main integration path is permitted. No branch switch, new branch, deployment, or production operation was performed.

## Policy guardrails

- Payment scope remains unchanged: no formal payment API integration, escrow/fund holding, automated collection verification, automated refunds, payouts, or real-money operation. The stated 5% worker commission + 5% maintenance, 0% customer fee, and materials exclusion remain subject to existing operating/legal decisions; no payment flow is activated here.
- Owner decisions remain owner decisions. A task that needs an owner choice must retain that blocker; no workers or customers are contacted, no staff roster is invented, no category/geography is selected, and no budget quote/funding approval is fabricated.
- A source/static/Mock/FakeFirestore result is labeled as such. Emulator, Android device, staging, production and field evidence are separate gates.
