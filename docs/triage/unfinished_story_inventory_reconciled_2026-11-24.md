# Unfinished Story Inventory (A–D)

- **Snapshot label:** 2026-11-24
- **Canonical source:** `prd.json`
- **PRD SHA-256:** `83be3f93bdeeb8f3ec19fe4ce335a8e967ce51dc3fc46ab92f9f14b018283bc3`
- **Git HEAD at snapshot:** `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`
- **Source worktree modified:** True

**Snapshot-date provenance — unresolved:** The repository/session audit label is 2026-11-24, while the filesystem mtimes observed immediately before this annotation are 2026-12-28. Filesystem mtimes are metadata, not authenticated content-generation times. Keep 2026-11-24 as a snapshot label only; the PRD hash binds the source bytes but does not resolve when this inventory was generated. Do not present the date as verified generation time or the inventory as current until chronology is reconciled.

This is the readable companion to the JSON inventory beside it. The PRD hash identifies the exact source bytes; the listed Git HEAD alone does not, because the PRD had uncommitted edits at snapshot time. The inventory includes every canonical PRD story whose status is not `DONE`. The request for 169 remains unresolved against 168 canonical non-DONE records; no 169th story is invented.

## Count reconciliation

| Measure | Count |
|---|---:|
| Requested unfinished stories | 169 |
| Canonical PRD stories | 403 |
| Canonical `DONE` stories | 235 |
| Canonical non-`DONE` stories / inventory records | 168 / 168 |
| Unique canonical PRD IDs | 403 |

UNRESOLVED: the canonical PRD contains 168 non-DONE story objects, not 169. No 169th canonical story ID/title has been identified; none is invented here.

TASKS.md contains historical cross-references (including MSG and ADMIN identifiers) that do not all exist as current PRD story objects with authoritative current status, priority, acceptance criteria, and dependencies. They do not establish one additional unfinished story. Reconcile with the project owner/source of the 169 request before calling the 169-story inventory complete.

Requirement-file IDs absent from the PRD: none found

Task-file identifiers absent from the PRD (historical cross-references; not established as current stories): `ADMIN-005`, `MSG-002`, `MSG-003`, `MSG-004`, `MSG-005`, `MSG-007`, `MSG-008`, `MSG-010`, `MSG-011`, `MSG-012`, `MSG-013`, `MSG-014`, `MSG-015`, `MSG-016`, `MSG-017`, `MSG-028`, `MSG-029`, `MSG-030`, `MSG-031`

### PRD status counts

| Status | Stories |
|---|---:|
| `BLOCKED` | 4 |
| `DONE` | 235 |
| `IMPLEMENTING` | 15 |
| `IN_PROGRESS` | 22 |
| `NOT_STARTED` | 73 |
| `TESTING` | 15 |
| `UNVERIFIED` | 8 |
| `VERIFICATION_PENDING` | 31 |

## Provisional A–D triage

These classifications are repository triage, not owner-approved product policy. They do not authorize production actions, provider calls, money movement, worker eligibility, service activation, or a pilot.

| Category | Definition | Stories | Full stories startable now |
|---|---|---:|---:|
| **A** | Authorized repository-only implementation/tests that can proceed without a production write, money effect, service activation, legal/policy choice, or new approval. | 33 | 18 |
| **B** | Tooling/evidence/verification work; assess or add no-cost tests and source guards. Do not install paid tooling or add/change dependencies without authorization. Missing JVM/Android/emulator/device evidence remains explicit. | 41 | 2 |
| **C** | Externally gated by owner/legal/provider/credential/real-project/device/policy evidence. Read-only review and isolated fakes are allowed; do not invent decisions or execute external actions. | 67 | 0 |
| **D** | The requested end state would perform or operationally enable a prohibited live action (production deploy, real-money/refund/payout, worker eligibility, activated service, or pilot). Only inert negative tests, fail-closed safeguards, and documentation are allowed. | 27 | 0 |

| A–D total | Stories |
|---|---:|
| Total inventoried | 168 |

## E — unresolved (not a fifth category)

E is deliberately **undefined and unassigned**. The user directed that no category E definition or story assignment be invented.

- State: `UNRESOLVED`
- Definition: not supplied.
- Assigned story IDs: none.

### Planning and evidence rules

- Effort ranges are rough engineering-only triage estimates inferred from recorded acceptance items/files/test scope; they are not estimates recorded by the product owner and exclude external wait, review, release and service operations.
- Operating costs are cost drivers, not prices. No cost, usage volume, provider rate, recurring budget, or ROI is invented.
- The PRD acceptance criteria, verification plan, test descriptions/results, limitations and blockers are copied as recorded; missing source fields are represented as empty/not recorded, not filled with invented requirements.
- A test plan is not an executed test. The status/evidence text distinguishes executed local tests, written/unrun Android/emulator/device tests, fake-Firestore tests and real provider/production evidence where the PRD records that distinction.
- A=repository work does not authorize deploy, production mutation, service/worker activation, or money movement. Category D scopes are not to be implemented as live functionality.
- The PRD verification notes are copied as recorded at this snapshot and can be historical; the inventory itself does not re-run earlier evidence or convert historical notes into current passes.
- “Full-story startable now” means the repository-scoped story work can begin; it does not mean acceptance is already verified. Required emulator/device/provider/production evidence and prohibited live end states remain blocked or unverified.
- An empty specific_blockers list means no specific blocker was recorded in the source fields extracted; it is not an owner-confirmed statement that no blocker exists.

## Quick index

| ID | Story | Status | Priority | Category | Dependencies | Full story startable | Effort range |
|---|---|---|---|---|---|---|---|
| `MSG-001` | Migrate SMS and OTP to UgaText with a provider-independent layer and offline-worker alerts | `VERIFICATION_PENDING` | `P0` | **C** | — | No | 1–2 engineer-days for assessment/criteria discovery; implementation estimate TBD |
| `SEC-003` | Configure Firebase Storage security rules for private KYC documents | `VERIFICATION_PENDING` | `P0` | **B** | SEC-001 | No | XS — 0.5–1 engineer-day |
| `ADMIN-001` | Architecture & Spec for Separate Administrative Web Dashboard | `UNVERIFIED` | `P1` | **A** | SEC-003 | No | XS — 0.5–1 engineer-day |
| `PAY-005` | Job Payment Fees & Platform Deductions | `IN_PROGRESS` | `P2` | **D** | — | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `REG-001` | First-Time Worker Registration Fee (Future) | `UNVERIFIED` | `P2` | **D** | — | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `REG-004` | Worker Profile Photo (Future) | `UNVERIFIED` | `P2` | **C** | — | No | XS — 0.5–1 engineer-day |
| `COMM-002` | Community Feature Removal (Future) | `UNVERIFIED` | `P3` | **B** | — | No | XS — 0.5–1 engineer-day |
| `LEGAL-001` | Liability Disclaimer (Future) | `UNVERIFIED` | `P2` | **C** | — | No | S — 1–3 engineer-days |
| `AUTH-012` | Preserve Existing Authentication/Onboarding Requirements (Future Note) | `UNVERIFIED` | `P0` | **A** | — | Yes | S — 1–3 engineer-days |
| `MAP-003` | Google Maps Fallback for Active-Job Screen (Future) | `UNVERIFIED` | `P2` | **C** | MAP-002 | No | L — 1–3 engineer-weeks |
| `AT-004` | End-to-end Africa's Talking OTP Authentication Flow Testing | `UNVERIFIED` | `P1` | **C** | AT-002, AT-003 | No | M — 3–7 engineer-days |
| `REM-003` | Split god classes and establish module boundaries | `IN_PROGRESS` | `HIGH` | **A** | REM-001 | Yes | S — 1–3 engineer-days |
| `REM-007` | Restore release signing and hardening | `IN_PROGRESS` | `HIGH` | **C** | REM-001, REM-006 | No | S — 1–3 engineer-days |
| `REM-008` | Remediate vulnerable and mismatched dependencies | `IN_PROGRESS` | `MEDIUM` | **B** | REM-002 | No | S — 1–3 engineer-days |
| `REM-009` | Add predeploy, staging and rollback | `IN_PROGRESS` | `MEDIUM` | **C** | REM-002, REM-005 | No | S — 1–3 engineer-days |
| `REM-011` | Remove and rotate the committed SMS/OTP key | `IN_PROGRESS` | `HIGH` | **C** | — | No | S — 1–3 engineer-days |
| `REM-014` | Bind Storage writes to stored job ownership | `VERIFICATION_PENDING` | `HIGH` | **B** | REM-010 | No | XS — 0.5–1 engineer-day |
| `REM-017` | Enforce App Check and rate limits | `IN_PROGRESS` | `HIGH` | **C** | REM-011, REM-022 | No | S — 1–3 engineer-days |
| `REM-027` | Implement refunds | `IN_PROGRESS` | `CRITICAL` | **D** | REM-002, REM-026 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `REM-034` | Implement real SOS dispatch | `VERIFICATION_PENDING` | `CRITICAL` | **C** | REM-002, REM-011 | No | S — 1–3 engineer-days |
| `REM-035` | Add server push and escalation | `VERIFICATION_PENDING` | `CRITICAL` | **C** | REM-034, REM-023 | No | XS — 0.5–1 engineer-day |
| `REM-038` | Add SOS throttling, dedup and admin audit | `VERIFICATION_PENDING` | `MEDIUM` | **B** | REM-034, REM-023 | No | S — 1–3 engineer-days |
| `REM-040` | Make admin escalation reachable | `VERIFICATION_PENDING` | `MEDIUM` | **B** | REM-023, REM-035 | No | XS — 0.5–1 engineer-day |
| `REM-047` | Move money to integer minor units | `VERIFICATION_PENDING` | `HIGH` | **A** | REM-046 | Yes | S — 1–3 engineer-days |
| `REM-049` | Bound and index list reads | `VERIFICATION_PENDING` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-053` | Add provider contract tests and a real Maps key | `IN_PROGRESS` | `MEDIUM` | **C** | REM-005 | No | S — 1–3 engineer-days |
| `REM-056` | Fix typography and add localisation | `IN_PROGRESS` | `HIGH` | **A** | REM-001 | Yes | S — 1–3 engineer-days |
| `REM-057` | Standardise money and error presentation | `IN_PROGRESS` | `MEDIUM` | **B** | REM-056 | No | XS — 0.5–1 engineer-day |
| `REM-058` | Add UI test hooks and screenshot tests | `IN_PROGRESS` | `MEDIUM` | **B** | REM-001, REM-005 | No | S — 1–3 engineer-days |
| `REM-059` | Add crash, ANR and performance telemetry | `IN_PROGRESS` | `HIGH` | **C** | REM-001, REM-007 | No | S — 1–3 engineer-days |
| `REM-061` | Replace polling with push where possible | `VERIFICATION_PENDING` | `MEDIUM` | **C** | REM-035 | No | XS — 0.5–1 engineer-day |
| `REM-063` | Add retries, circuit breaking and SLOs | `IN_PROGRESS` | `MEDIUM` | **C** | REM-059 | No | S — 1–3 engineer-days |
| `REM-065` | Add coverage and critical-path E2E | `IN_PROGRESS` | `HIGH` | **B** | REM-064 | No | S — 1–3 engineer-days |
| `SAFETY-001` | Versioned, rule-based commission policy that refuses rather than clamps | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-002` | Least-privilege administrative role matrix and purpose-gated sensitive-record access | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-003` | Graduated enforcement with appeals and no record deletion | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-004` | Consent ledger with content-addressed legal documents and withdrawal | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-005` | Versioned job agreement with immutable originals and refused stale amendments | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-006` | Location privacy: exact GPS is default-deny and the public card is an allow-list | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-007` | Dispute lifecycle that freezes settlement and separates the decider from the appeal | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-008` | Cancellation policy for the seven brief cases with no invented penalty percentage | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-010` | Review moderation that repairs the reputation aggregate and refuses conflict-of-interest moderation | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-011` | Tamper-evident audit trail for reading another person's private data | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `SAFETY-012` | Retention by category with legal holds that outrank every expiry | `VERIFICATION_PENDING` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `INT-001` | Bring posted jobs into the dispatch status vocabulary | `NOT_STARTED` | `P1` | **B** | — | Yes | XS — 0.5–1 engineer-day |
| `INT-002` | Write the dispatchEnabled opt-in | `NOT_STARTED` | `P1` | **B** | INT-001 | No | XS — 0.5–1 engineer-day |
| `INT-003` | Decide the dispatch centre when a job has no coordinates | `NOT_STARTED` | `P1` | **C** | INT-001, INT-002 | No | XS — 0.5–1 engineer-day |
| `INT-004` | Prove matching end to end on the emulator | `NOT_STARTED` | `P1` | **B** | INT-001, INT-002, INT-003 | No | XS — 0.5–1 engineer-day |
| `INT-005` | Stamp a pricing policy version on every job | `NOT_STARTED` | `P1` | **B** | — | Yes | XS — 0.5–1 engineer-day |
| `INT-006` | Replace the hardcoded 10 percent with resolveFeePolicy | `IN_PROGRESS` | `P1` | **D** | INT-005 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `INT-007` | Create and accept a versioned job agreement | `NOT_STARTED` | `P1` | **C** | INT-001 | No | XS — 0.5–1 engineer-day |
| `INT-009` | Apply the cancellation policy through the existing refund path | `NOT_STARTED` | `P1` | **D** | INT-008 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `INT-010` | Extend the existing consent documents instead of adding a second store | `NOT_STARTED` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `INT-011` | Teach the retention sweep about legal holds | `NOT_STARTED` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `INT-012` | Implement the data correction right | `NOT_STARTED` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `INT-013` | Create enforcement records that gate user capabilities | `NOT_STARTED` | `P1` | **C** | — | No | XS — 0.5–1 engineer-day |
| `INT-014` | Merge incident reporting into the existing reports path | `NOT_STARTED` | `P1` | **B** | INT-013 | No | XS — 0.5–1 engineer-day |
| `INT-015` | Replace the admin claim boolean with a role-based operator authorization | `NOT_STARTED` | `P1` | **B** | — | No | XS — 0.5–1 engineer-day |
| `INT-016` | Audit every read and write of sensitive records | `NOT_STARTED` | `P1` | **B** | INT-015 | No | S — 1–3 engineer-days |
| `GAP-001` | Deploy rules, indexes and functions to a real Firebase project | `NOT_STARTED` | `P0` | **D** | GAP-021 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `GAP-002` | Worker can submit identity verification from the app | `VERIFICATION_PENDING` | `P0` | **B** | GAP-003 | No | S — 1–3 engineer-days |
| `GAP-003` | Admin KYC approval writes an existing document | `VERIFICATION_PENDING` | `P0` | **D** | GAP-002 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `GAP-004` | Every money-moving admin callable writes an audit record | `VERIFICATION_PENDING` | `P0` | **B** | GAP-005 | No | XS — 0.5–1 engineer-day |
| `GAP-005` | The admin audit guard detects every gate form | `VERIFICATION_PENDING` | `P0` | **B** | — | No | XS — 0.5–1 engineer-day |
| `GAP-006` | Role-based operator authorization replaces the claim boolean | `VERIFICATION_PENDING` | `P0` | **C** | GAP-005 | No | M — 3–7 engineer-days |
| `GAP-009` | Prohibited services policy | `IN_PROGRESS` | `P0` | **C** | GAP-008 | No | XS — 0.5–1 engineer-day |
| `GAP-011` | Payment receipts | `IMPLEMENTING` | `P0` | **A** | — | Yes | S — 1–3 engineer-days |
| `GAP-013` | Provider response to a review | `NOT_STARTED` | `P2` | **A** | GAP-012 | Yes | XS — 0.5–1 engineer-day |
| `GAP-015` | Dispute appeals | `VERIFICATION_PENDING` | `P0` | **A** | INT-008 | Yes | XS — 0.5–1 engineer-day |
| `GAP-016` | Administrative web dashboard | `NOT_STARTED` | `P2` | **A** | GAP-006 | No | XS — 0.5–1 engineer-day |
| `GAP-017` | Crash and ANR telemetry | `NOT_STARTED` | `P2` | **C** | GAP-023 | No | XS — 0.5–1 engineer-day |
| `GAP-018` | Release signing and Play artifact | `NOT_STARTED` | `P0` | **C** | — | No | XS — 0.5–1 engineer-day |
| `GAP-019` | Supervised end-to-end pilot on real devices | `NOT_STARTED` | `P0` | **D** | GAP-001, GAP-002, GAP-003, INT-001, INT-002 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `GAP-020` | Accessibility pass with a screen reader | `NOT_STARTED` | `P2` | **B** | — | No | XS — 0.5–1 engineer-day |
| `GAP-021` | MTN MoMo sandbox verification | `NOT_STARTED` | `P0` | **C** | — | No | XS — 0.5–1 engineer-day |
| `GAP-022` | Escrow legal characterisation | `NOT_STARTED` | `P0` | **C** | — | No | XS — 0.5–1 engineer-day |
| `GAP-023` | DPIA and data-collector registration | `NOT_STARTED` | `P0` | **C** | — | No | XS — 0.5–1 engineer-day |
| `GAP-024` | Published, lawyer-reviewed Terms and Privacy Notice | `NOT_STARTED` | `P0` | **C** | GAP-023 | No | S — 1–3 engineer-days |
| `GAP-025` | Job status vocabulary and dispatchEnabled are consistent end to end | `NOT_STARTED` | `P0` | **B** | — | No | S — 1–3 engineer-days |
| `GAP-026` | Integrate the commission module into the real price path | `IN_PROGRESS` | `P1` | **D** | — | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `REM-082` | The operator desk cannot see an SOS raised on someone else's phone | `IN_PROGRESS` | `CRITICAL` | **A** | REM-081 | Yes | S — 1–3 engineer-days |
| `REM-124` | The job machine has no PAUSED state, so a resident who needs to stop for a day must cancel | `NOT_STARTED` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-125` | A worker cannot record unavailability, so dispatch keeps offering work they cannot take | `VERIFICATION_PENDING` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-126` | A suspended person can sign up again on the same number and reach the platform | `NOT_STARTED` | `HIGH` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-127` | Reviews run worker-to-resident only, so a resident's behaviour is unrated | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-128` | A message inside a job cannot be reported, so harassment in chat has no route to a moderator | `VERIFICATION_PENDING` | `HIGH` | **B** | — | No | S — 1–3 engineer-days |
| `REM-129` | Room-to-Firestore sync has no conflict test, so the offline merge is asserted only by inspection | `NOT_STARTED` | `HIGH` | **B** | — | No | S — 1–3 engineer-days |
| `REM-130` | Notifications are fire-and-forget: no history and no outbox, so a lost message is invisible | `NOT_STARTED` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-131` | Onboarding has no appointment step, so a worker who needs help must find a person | `NOT_STARTED` | `LOW` | **C** | — | No | S — 1–3 engineer-days |
| `REM-132` | There is no general support ticket, so an ordinary account question has no home | `IN_PROGRESS` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-133` | An old app build can call the backend forever, so a breaking change has no floor | `NOT_STARTED` | `HIGH` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-134` | Product analytics has no trusted source, so any dashboard would read client telemetry | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-135` | The bug report cannot carry a screenshot, so a display defect must be described in words | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-136` | A job cannot be booked for a future date, so every job is implicitly 'now' | `NOT_STARTED` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-137` | Account deletion explains what is kept but not why, so the policy reads as an evasion | `NOT_STARTED` | `LOW` | **C** | — | No | S — 1–3 engineer-days |
| `REM-138` | A profession and a service are the same object, so a plumber cannot be one thing offering three | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-139` | The service catalogue is compiled Kotlin, so adding a category needs a Play release | `NOT_STARTED` | `HIGH` | **C** | — | No | S — 1–3 engineer-days |
| `REM-140` | A service has no location limits, so a service that cannot travel is offered nationally | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-141` | There is no way to save a worker or rehire one, so repeat work starts from search | `NOT_STARTED` | `MEDIUM` | **A** | — | Yes | S — 1–3 engineer-days |
| `REM-142` | There are no referral codes, so word of mouth is untracked and unrewarded | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-143` | A worker cannot see their own performance, so the score exists only as a surprise | `NOT_STARTED` | `MEDIUM` | **C** | — | No | S — 1–3 engineer-days |
| `REM-144` | A dispute has no human-readable reference, so 'quote your reference' is impossible | `IN_PROGRESS` | `HIGH` | **B** | — | No | L — 1–3 engineer-weeks |
| `REM-145` | Operator entries in the drawer are gated by a host boolean, not by a capability check | `IN_PROGRESS` | `HIGH` | **B** | — | No | M — 3–7 engineer-days |
| `SCN-003` | A worker becomes incapacitated during an active job | `VERIFICATION_PENDING` | `HIGH` | **C** | — | No | M — 3–7 engineer-days |
| `SCN-008` | Someone impersonates customer support | `VERIFICATION_PENDING` | `HIGH` | **B** | — | No | S — 1–3 engineer-days |
| `SAFETY-013` | A safety appeal is decided only by an operator holding appeal.decide | `NOT_STARTED` | `P1` | **A** | GAP-006 | No | S — 1–3 engineer-days |
| `SAFETY-014` | An account recovery is decided by a different operator than the one who reviewed it | `NOT_STARTED` | `P1` | **A** | GAP-006 | No | S — 1–3 engineer-days |
| `FULL-001` | Canonical payment contracts | `IMPLEMENTING` | `P0` | **C** | — | No | XL — 3–8 engineer-weeks |
| `FULL-002` | Collection initiation | `NOT_STARTED` | `P0` | **D** | FULL-001, FULL-021 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-003` | Collection reservation | `IMPLEMENTING` | `P0` | **A** | FULL-001 | No | S — 1–3 engineer-days |
| `FULL-004` | Collection verification | `NOT_STARTED` | `P0` | **D** | FULL-001, FULL-003 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-005` | Atomic collection escrow application | `NOT_STARTED` | `P0` | **D** | FULL-004 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-006` | Collection failure recovery | `NOT_STARTED` | `P0` | **D** | FULL-003, FULL-005 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-007` | Real MoMo verification | `BLOCKED` | `P0` | **C** | FULL-002, FULL-004, FULL-005, FULL-006 | No | S — 1–3 engineer-days |
| `FULL-008` | Automatic reconciliation | `NOT_STARTED` | `P0` | **D** | FULL-001, FULL-006 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-009` | Manual reconciliation | `NOT_STARTED` | `P0` | **A** | FULL-008 | No | S — 1–3 engineer-days |
| `FULL-010` | Refund eligibility | `TESTING` | `P0` | **D** | FULL-001, FULL-005 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-011` | Refund idempotency | `NOT_STARTED` | `P0` | **D** | FULL-010 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-012` | Refund execution | `NOT_STARTED` | `P0` | **D** | FULL-011 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-013` | Refund status verification | `BLOCKED` | `P0` | **C** | FULL-012 | No | S — 1–3 engineer-days |
| `FULL-014` | Refund recovery | `NOT_STARTED` | `P0` | **D** | FULL-013 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-015` | Atomic refund effects | `NOT_STARTED` | `P0` | **D** | FULL-014 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-016` | Payout execution | `NOT_STARTED` | `P0` | **D** | FULL-001, FULL-020 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-017` | Payout recovery | `NOT_STARTED` | `P0` | **D** | FULL-016 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-018` | Material advances | `BLOCKED` | `P0` | **D** | FULL-016, FULL-017 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-019` | Atomic dispute settlement | `NOT_STARTED` | `P0` | **D** | FULL-010, FULL-016 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-020` | Financial ledger | `NOT_STARTED` | `P0` | **D** | FULL-001, FULL-005, FULL-015 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-021` | Authoritative quotes | `IMPLEMENTING` | `P1` | **B** | FULL-001 | No | S — 1–3 engineer-days |
| `FULL-022` | Quote submission | `IMPLEMENTING` | `P1` | **B** | FULL-021 | No | S — 1–3 engineer-days |
| `FULL-023` | Quote acceptance | `IMPLEMENTING` | `P1` | **B** | FULL-022 | No | S — 1–3 engineer-days |
| `FULL-024` | Job synchronization | `IMPLEMENTING` | `P1` | **C** | FULL-023 | No | S — 1–3 engineer-days |
| `FULL-025` | Dispatch eligibility and pauses | `TESTING` | `P0` | **A** | — | Yes | S — 1–3 engineer-days |
| `FULL-026` | Real provider directory | `NOT_STARTED` | `P1` | **C** | FULL-025 | No | S — 1–3 engineer-days |
| `FULL-027` | Accurate location | `NOT_STARTED` | `P1` | **A** | FULL-026 | No | S — 1–3 engineer-days |
| `FULL-028` | Durable notifications | `NOT_STARTED` | `P1` | **A** | FULL-024 | No | S — 1–3 engineer-days |
| `FULL-029` | Reliable chat and pagination | `IMPLEMENTING` | `P1` | **B** | — | No | L — 1–3 engineer-weeks |
| `FULL-030` | Executed secure recovery | `NOT_STARTED` | `P1` | **C** | — | No | S — 1–3 engineer-days |
| `FULL-031` | Incapacity operator lifecycle | `NOT_STARTED` | `P1` | **A** | FULL-019 | No | S — 1–3 engineer-days |
| `FULL-032` | Incapacity reference recovery | `NOT_STARTED` | `P1` | **A** | FULL-031 | No | S — 1–3 engineer-days |
| `FULL-033` | Incapacity timer clocks | `NOT_STARTED` | `P1` | **A** | FULL-031 | No | S — 1–3 engineer-days |
| `FULL-034` | Operator backend | `NOT_STARTED` | `P1` | **A** | FULL-009, FULL-031 | No | S — 1–3 engineer-days |
| `FULL-035` | Operator Android workflow | `NOT_STARTED` | `P1` | **B** | FULL-034 | No | S — 1–3 engineer-days |
| `FULL-036` | KYC payload compatibility | `TESTING` | `P1` | **B** | — | No | S — 1–3 engineer-days |
| `FULL-037` | KYC changes-required resubmission | `TESTING` | `P1` | **B** | FULL-036 | No | M — 3–7 engineer-days |
| `FULL-038` | Authoritative training | `IMPLEMENTING` | `P1` | **C** | FULL-037 | No | M — 3–7 engineer-days |
| `FULL-039` | Client-write security audit | `IMPLEMENTING` | `P0` | **B** | FULL-036 | No | M — 3–7 engineer-days |
| `FULL-040` | Dispute callable boundary | `IMPLEMENTING` | `P0` | **B** | FULL-019, FULL-039 | No | M — 3–7 engineer-days |
| `FULL-041` | Authentication audit | `NOT_STARTED` | `P0` | **A** | FULL-030, FULL-039 | No | S — 1–3 engineer-days |
| `FULL-042` | Complete data export | `IMPLEMENTING` | `P1` | **C** | FULL-029 | No | M — 3–7 engineer-days |
| `FULL-043` | Recoverable export delivery | `IMPLEMENTING` | `P1` | **C** | FULL-042 | No | M — 3–7 engineer-days |
| `FULL-044` | Deletion blockers | `IMPLEMENTING` | `P0` | **C** | FULL-019, FULL-039 | No | L — 1–3 engineer-weeks |
| `FULL-045` | Server-discovered deletion | `NOT_STARTED` | `P1` | **A** | FULL-044 | No | S — 1–3 engineer-days |
| `FULL-046` | Retention starvation | `IMPLEMENTING` | `P1` | **C** | — | No | M — 3–7 engineer-days |
| `FULL-047` | Single retention policy | `BLOCKED` | `P1` | **C** | FULL-045, FULL-046 | No | S — 1–3 engineer-days |
| `FULL-048` | Meaningful Android instrumentation | `NOT_STARTED` | `P1` | **B** | FULL-024, FULL-029, FULL-035, FULL-038 | No | S — 1–3 engineer-days |
| `FULL-049` | Cross-system lifecycle integration | `NOT_STARTED` | `P1` | **D** | FULL-007, FULL-018, FULL-028, FULL-040, FULL-043, FULL-045, FULL-048 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-050` | Final readiness verification | `NOT_STARTED` | `P1` | **D** | FULL-049, FULL-047, FULL-041 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-051` | Settlement push must not invent escrow application | `TESTING` | `P0` | **B** | FULL-001 | No | S — 1–3 engineer-days |
| `FULL-052` | Canonical job statuses must reach SMS delivery | `TESTING` | `P1` | **B** | FULL-025 | No | S — 1–3 engineer-days |
| `FULL-053` | SMS fallback must fit the authoritative dispatch window | `TESTING` | `P1` | **B** | FULL-025, FULL-028 | No | M — 3–7 engineer-days |
| `FULL-054` | Initial KYC submissions must enter the operator queue | `TESTING` | `P1` | **A** | FULL-036 | No | S — 1–3 engineer-days |
| `FULL-055` | Activation prerequisites and durable grant audit must commit atomically | `TESTING` | `P0` | **D** | FULL-037, FULL-038 | No | Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only |
| `FULL-056` | Collection evidence must reject fractional decimals before numeric conversion | `TESTING` | `P0` | **B** | FULL-001 | No | M — 3–7 engineer-days |
| `FULL-057` | New collection success must carry an exact provider job reference | `TESTING` | `P0` | **B** | FULL-001 | No | M — 3–7 engineer-days |
| `FULL-058` | Collection lookup must reject ambiguous and malformed identities | `TESTING` | `P0` | **C** | FULL-001 | No | S — 1–3 engineer-days |
| `FULL-059` | Confirmation must retain the authorized server snapshot | `TESTING` | `P0` | **C** | FULL-001 | No | S — 1–3 engineer-days |
| `FULL-060` | Malformed or unknown collection state cannot certify success or enter verification | `TESTING` | `P0` | **C** | FULL-001 | No | S — 1–3 engineer-days |
| `FULL-061` | Stored currency coercion cannot manufacture monetary success evidence | `TESTING` | `P0` | **C** | FULL-001 | No | S — 1–3 engineer-days |

## Per-story records

### `MSG-001` — Migrate SMS and OTP to UgaText with a provider-independent layer and offline-worker alerts

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: Store UGATEXT_CLIENT_ID / UGATEXT_CLIENT_SECRET in Secret Manager; Fund the wallet. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: No / unknown.

No acceptance criteria recorded in the source PRD field.

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Committed and pushed; PR #188 merged at 91e68ad, and rounds MSG-002..MSG-008 are open as PR #189. Provider contract read from the live OpenAPI 3.0.3 spec, /health and docs.ugatext.com on 2026-11-24 (curl is blocked from this sandbox; fetch_page is the only route). Final evidence on 0fe0ef9: pure-core 1188/1188, callables 85/85, rules 134 declared / 124 executed, guards 84/85 (check_lint_report needs a Gradle artifact), A-gate 96.99/90.39/97.25, every CI job green including Release build (R8 + shrink). Seven rounds of self-audit found seven defects, all of the same family -- a feature whose implementation exists and whose call site was never connected, or whose effect was never written, or whose required input was never supplied: (1) push_then_sms sent the SMS immediately instead of deferring; (2) sms_suppressions was read by canContact and written by nothing; (3) /j/{ref} had no resolver; (4) sendSmsAlert, the primary job alert and SOS, still dialled Africa's Talking; (5) UgaText OTP was never wired into sendOtp/verifyOtp and the SMS provider could not be constructed at all; (6) the delivery ledger's delivered/failed counters were written by nothing, so the admin monitor reported zero forever; (7) the SMS deep link could not be opened because the resolver demanded a jobId the link never carried. Each has a regression test, and two of them were caught by CI rather than by review (an unmigrated deployment sending no SMS at all, and a Kotlin compile error). No live SMS sent and no real OTP delivered -- see docs/qa/PRODUCTION_SMS_TEST_PLAN.md for the approval sheet. Africa's Talking code left in place, demoted behind LEGACY_SMS_FALLBACK_ENABLED, as the rollback path. | MSG-018 (2026-11-24, on PR #190): the retry rule was exported, documented and unit-tested while nothing in production called it -- the pending-SMS sweep wrote `status: dropped` and `droppedReason: invalid_number` for EVERY send failure, so a rate limit, timeout or 5xx discarded the message permanently and told the operator to fix a phone number that was fine. `failureDisposition` now retries the four transient kinds up to MAX_TRANSIENT_FAILURES (3), keeping the row `pending` with a pushed-forward `dueAt` so `decideDispatch` re-runs every stopping rule before it sends again, and reserves `invalid_number` for `INVALID_NUMBER` alone. Proven by tests that fail on the old behaviour for all four kinds; `failureDisposition` registered with check_orphaned_exports. Counts after the change: 1304 unit (1219 pure-core + 85 callables), A 97.37/90.38/97.61, index.js 33.61 %, D 73.80 %, 7,295 of 20,143 compiled lines (36.2 %). | MSG-019: the per-job spend ceiling (maxWorkersPerJob, 40) was enforced in nextDispatchStep and could not be changed from the environment at all -- dispatchConfigFromEnv read five DISPATCH_* variables and never this one, while batchPolicyFromEnv read SMS_MAX_WORKERS_PER_JOB and nothing called it, so the knob looked wired to two systems and was wired to none. Extracted maxWorkersPerJobFromEnv into matching/dispatch.ts (testable, and the first version of the test copied its logic instead of calling it -- corrected), DISPATCH_MAX_WORKERS_PER_JOB wins over the legacy name, 0/nonsense falls back to 40 rather than contacting nobody. Removed the duplicate SMS_RADIUS_LADDER_KM spelling. docs/ops/DISPATCH_KNOBS.md lists every knob with its reader and failure mode. Counts: 1306 unit (1221 pure-core + 85 callables), A 97.35/90.38/97.60, index.js 33.58 %, D 73.78 %, 7,303 of 20,179 (36.2 %). | MSG-020: the instance MSG-017 missed. onJobCreated and onSosIncidentCreated mount only AFRICA_TALKING_SECRETS but both reach sendSmsAlert, which prefers UgaText -- so district alerts used the retired provider and the safety-critical SOS alert had no working provider on a UgaText-only deployment. The guard that was supposed to catch this accepted ANY secret (mountsAnySecret); it now requires the bundle each reader names, and distinguishes a wrong mount from a missing one. Its --selftest had a duplicated copy of the traversal that still applied the old rule; both now share findUnmountedSecretReaders. Proved by reverting index.ts: the guard reports both functions and names the missing bundle. Sixth SOS emulator case asserts UgaText is used and the legacy transport is never dialled (cannot run here -- no Java; CI proves it). SOS pin 5 -> 6. | MSG-021: HTTP 422 is overloaded by UgaText -- NUMBER_SUPPRESSED_ON_OPT_OUT_LIST and INVALID_PHONE_NUMBER share it -- and classifyFailure keyed on the status alone, so a recipient who replied STOP was recorded as INVALID_NUMBER. Added a SUPPRESSED kind, checked before the bare status; not transient, not batch-fatal, and in NO_FALLBACK_KINDS (texting them from the legacy provider is the worst answer to STOP). failureDropReason maps SUPPRESSED to the existing opted_out reason, not transient_failure. Three tests, confirmed failing on the old classifier. Counts: 1309 unit (1224 pure-core + 85 callables), A 97.35/90.39/97.60, D 73.83 %, 7,320 of 20,211. | MSG-022: the two closing-notice helpers (`buildClosedNotice`, `planAttemptClosing`) were written, unit-tested and had ZERO production callers, while their own test asserted "an expired attempt notifies every candidate, including any who never answered" -- a guarantee nothing implemented. A worker contacted about a job that then lapsed heard nothing at all, and `acceptDispatch` carried a hand-copied ASSIGNED string beside the tested one. Fixed: acceptDispatch builds its loser push from `buildClosedNotice`; declineDispatch calls `planAttemptClosing` when the last candidate declines and pushes EXPIRED to everyone who never answered; the sweep's ALL_TIMED_OUT expiry notifies through a new optional `notifyAttemptExpired` port on `DispatchPorts` (a port, not an FCM import, so the runner stays pure and the caller owns delivery per MATCH-009), sent after the attempt close so a failed push cannot lose the durable fact. Both helpers registered with check_orphaned_exports (17 -> 19). Proven: 3 pure content tests (no deep link on any closing reason, winner never named, expired plan addresses each candidate exactly once) and 2 runner tests that FAIL when the port call is disabled (26/2 before, 28/0 after). The decline-path push is observable only in the emulator suite because `sendUserPush` is module-local; CI runs it, no Java here. Counts: 1314 unit (1229 pure-core + 85 callables), A 97.35/90.35/97.60, B 33.55 %, D 73.69 %, index.js 7,362 of 20,264 (36.3 %). | MSG-023: `fallbackPermitted` promises in its own docstring that a successful modern send is never sent again, and then fell through to Africa's Talking for TIMEOUT and NETWORK -- the two kinds where the outcome is unknown (the request "may not have reached the provider at all" also means it may have, with only the reply lost). The Idempotency-Key that makes a retry safe is UgaText's; AT has a different key space and no idea the message is queued, so one alert reaches one handset twice. Excluded both kinds from the fallback; SERVER and RATE_LIMIT remain (the provider answered and refused). Same-provider retry is unchanged and still carries the same key, per smsProvider.ts:48. Test fails on the old code (16/1 before, 17/0 after). Counts: 1315 unit (1230 pure-core + 85 callables), A 97.35/90.35/97.60, B 33.55 %, D 73.71 %, index.js 7,362 of 20,281 (36.3 %). | MSG-024: `batchPolicyFromEnv` (SMS_PUSH_GROUP_SIZE, SMS_SMS_GROUP_SIZE, SMS_MAX_RADIUS_KM, SMS_MAX_WORKERS_PER_JOB) had no production caller and the runner never passed a `batchPolicy` to `nextDispatchStep`, so every dispatch ran on DEFAULT_BATCH_POLICY and DISPATCH_KNOBS.md documented knobs that nothing read -- MSG-019 a second time. Fixed by carrying the policy on DispatchConfig and calling batchPolicyFromEnv from dispatchConfigFromEnv; SMS_MAX_RADIUS_KM and the response-rate floor now bind. Deliberately NOT wiring smsGroupSize/pushGroupSize: they default to 10/5 against DISPATCH_CANDIDATES_PER_GROUP 3, so wiring them would triple billable messages per group on every existing deployment. Two runner tests fail when the pass-through is removed. batchPolicyFromEnv registered with check_orphaned_exports (19 -> 20). Counts: 1317 unit (1232 pure-core + 85 callables), A 97.36/90.36/97.60, B 33.52 %, D 73.70 %, index.js 7,371 of 20,303 (36.3 %). | MSG-025: the provider documents "The `message.*` names are accepted aliases of the `sms.*` names", and `ugatextInbound` gated on `event.startsWith("sms.")` -- so a `message.delivered` receipt was answered 200 `{ignored}` and discarded. The 200 is the damage: the provider stops retrying, the delivery is never recorded, and the staleness sweep later marks a delivered message `unknown` permanently. Fixed with `canonicalDeliveryEvent` (normalises message.* -> sms.*, case/whitespace-insensitive, returns null for non-delivery events). Same commit fixes a guard hole: check_no_pii_logs matched names the codebase does not use (phoneNumber, nationalIdNumber) and NONE of the names it does (msisdn 41x, nin 13x, senderId), so `{ msisdn }` passed while `{ recipientPhone }` was caught; surface list widened with `to`/bare `phone` deliberately excluded to avoid false positives, and 6 selftest samples pin both directions. 4 alias tests, 2 fail on the old gate; new guard samples fail on the old list. canonicalDeliveryEvent registered with check_orphaned_exports (20 -> 21). Counts: 1321 unit (1236 pure-core + 85 callables), A 97.36/90.38/97.61, B 33.50 %, D 73.72 %, index.js 7,377 of 20,339 (36.3 %). | MSG-026: two cost ledgers, one rule, and only the daily one applied it. `addToDay` guards sandbox (`record.sandbox ? 0 : record.cost`, with a test), but `incrementMonthSpend` took only an amount and both send sites passed `record.cost` through. The provider knows a sandbox send is free (it checks `receipt.sandbox || UGATEXT_SANDBOX_NUMBERS.has(to)`) but only logs it. `readSpend.monthSpendUgx` is what `costRefusal` compares against `monthlyBudgetUgx`, so sandbox sends that reported a cost could eventually refuse LIVE job alerts with `monthly_budget_exhausted` -- a budget nobody spent. Fixed by giving `incrementMonthSpend` the same guard and passing `record.sandbox` from both call sites. 3 tests: sandbox writes nothing, live still increments, zero-cost live still writes nothing; the first fails when the guard is removed. Counts: 1324 unit (1239 pure-core + 85 callables), A 97.40/90.39/97.77, B 33.50 %, D 73.76 %, index.js 7,377 of 20,349 (36.3 %). | MSG-027: `costRefusal` implements `worker_cap` and `client_cap`, but BOTH production call sites passed the literals `workerTodayCount: 0, clientTodayCount: 0` -- a cap fed a constant zero never fires, so `maxSmsPerWorkerPerDay` (4) and `maxSmsPerClientPerDay` (200) stopped nothing while UGATEXT_COMPLETION_REPORT.md advertises them as shipped. The existing tests passed because they exercised the predicate with numbers production never produced. Fixed with `countTodaySends`, counting today's records per worker/client (not a second counter doc, which drifts on a failed send between writes); `COST_REFUSED`/`INVALID_NUMBER` rows are excluded so a refusal cannot spend an allowance, and yesterday is excluded. `workerUid`/`clientId` now carried onto the record (optional; skipped when absent rather than bucketed under undefined). 4 tests: per-worker count excludes yesterday, worker cap refuses with provider never called, client cap likewise, within-cap still sends; the counting test fails when the day filter or refusal exclusion is removed. countTodaySends registered with check_orphaned_exports (21 -> 22). Counts: 1328 unit (1243 pure-core + 85 callables), A 97.51/90.33/97.62, B 33.45 %, D 73.84 %, index.js 7,387 of 20,405 (36.2 %). | MSG-034..036 (FINAL PRODUCTION READINESS REVIEW, 2026-11-24): three defects found by executing the production paths rather than reading them. (MSG-034) Routing SOS and district alerts through `sendOne` (MSG-029) put emergency traffic behind the wording guard, which was written for marketing copy, and the guard REFUSES rather than trims: a district named "Plot 5 Kampala" tripped `contains_street_address` and a long district name pushed the SOS body to 165 characters and tripped `multi_segment`. Before MSG-029 those two paths never ran the guard, so the net effect of the earlier fix was that an emergency alert could be refused -- the worst failure this codebase can cause. Fixed on both sides: `buildSosMessage` now clips job id and district to a 160-character single-segment budget (verified with a 200-character district and a 100-character job id), and `sendOne` gained exactly one sanctioned waiver -- `ALERT_WAIVABLE_WORDING` (`contains_street_address`, `multi_segment`) for `ALERT_WAIVABLE_PURPOSES` (`security_alert`, `job_district_alert`) only, declared as constants so no new call site can opt itself in. The person-protecting rules are NEVER waived (recipient phone number, National ID, promise of selection) and a test proves each still refuses an alert. (MSG-035) `reportConfigurationFaults` ran at the top of three scheduled jobs with an unguarded `store.set`, so a Firestore failure would have aborted the wallet monitor whose entire purpose is to warn that the wallet is empty; the write is now try/caught and the log line is still emitted. (MSG-036) WITHDRAWN IN REVIEW -- and the withdrawal is the finding. `sendOne` writes with `set` and checks no existing record, while `createLegacyProvider` documents that Africa's Talking has no idempotency cache (`replayed: false`), so a retried alert can bill and deliver twice. A pre-flight replay guard was written, unit-tested, and REVERTED before merge: `alertIdempotencyKey` is `alert_{purpose}_{msisdn}_{minute}`, a time-bucket dedupe key rather than a message identity, and `sms_messages/{key}` is overwritten by design on every attempt within that minute. The guard therefore treated a DIFFERENT, earlier, successful alert in the same bucket as a replay of the current one and returned `ok: true`, so `sendSmsAlert` reported SENT for an alert whose own provider call had failed -- caught by the SOS emulator suite on PR #195, not by the unit tests, which passed. A safety path claiming success it did not achieve is strictly worse than the double-bill, so the guard was withdrawn rather than patched: no available signal distinguishes a retry from a new alert sharing a bucket. What actually limits double-send today is `fallbackPermitted` refusing to fall back on TIMEOUT/NETWORK (MSG-023), which is tested. A correct fix needs a per-send identity (an incident id) carried into the message document -- a queue-identity change, recorded as an open item below. Every new test was confirmed to fail with its fix disabled. Counts: 1358 unit (1273 pure-core + 85 callables), 132 Firestore rules (142 tests counting 10 gated Storage cases), A 97.63/90.52/97.51, index.js 7,573 of 20,914 compiled lines (36.2 %), 89 guards (check_lint_report needs a Gradle artefact, as before), 69 selftests. Classified NOT READY FOR PRODUCTION: 0 deployments, 0 live sends, 0 OTP verifications. | PAY-004 (2026-11-24, doc-to-code audit): the 50% materials advance told the worker they had been paid while no money moved. `respondToMaterialAdvance(approve=true)` wrote `materialAdvanceStatus="DISBURSED"`, a fabricated receipt id (`img_receipt_hardware_store`) and a chat line crediting the worker MoMo wallet, all locally; `EscrowAndProofSheet` renders "50% Advance Disbursed ... Receipt upload verified" from that flag. A second function, `approveMaterialAdvance`, did the same with a device-computed amount and had zero callers. The paying callable `createMoMoMaterialAdvance` was registered in neither CallableContracts nor any call site, and `CallableContracts.payload()` throws for an unregistered name, so calling it was impossible by construction. Fixed: contract registered (jobId only, R08-P2-03 keeps amount and payee server-derived), FirebaseService.createMaterialAdvance written against the real return shape {success,payoutRef,advanceAmount,receiptCaptureDeadlineMs,message} and real status PENDING (the first wrapper guessed field names and would have reported failure on every genuine success), approval delegated to the server, dead fabricating function deleted, and a failed payout now leaves the request open and retryable rather than writing REJECTED. MaterialAdvancePaymentTest 4 cases, proving an unreachable payout service leaves the advance neither disbursed nor rejected. Still open: receipt capture and PENDING-to-settled transition, so the Disbursed line is unreachable in production.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `open_items`

```text
Store UGATEXT_CLIENT_ID / UGATEXT_CLIENT_SECRET in Secret Manager
```

- Source field: `open_items`

```text
Fund the wallet
```

- Source field: `open_items`

```text
Get the sender ID approved (UGATEXT_SENDER_ID)
```

- Source field: `open_items`

```text
Confirm OTP permission on the account, then set UGATEXT_OTP_ENABLED=true
```

- Source field: `open_items`

```text
Register both webhooks (delivery and inbound) and capture the signing secret
```

- Source field: `open_items`

```text
Provision OPPORTUNITY_REF_SECRET
```

- Source field: `open_items`

```text
One authorised live send to an internal number -- no delivery observed end to end
```

- Source field: `open_items`

```text
MSG-036 withdrawn: a replay guard needs a per-send identity (incident id) in `sms_messages`, otherwise it cannot distinguish a retry from a new alert in the same minute bucket; today a retried alert can still double-bill on the legacy leg, bounded by the TIMEOUT/NETWORK no-fallback rule (MSG-023)
```

- Source field: `open_items`

```text
SEC-1 (fixed in rules, pending deploy): `phoneVerified`/`momoNumberVerified`/`momoNumber`/`momoNumberUpdatedAt` were owner-writable, so a client could pass the payout gate without an OTP and skip the cool-off; added to both privileged-field helpers, 4 executed rules tests added (emulator suite cannot run here -- no Java)
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "1–2 engineer-days for assessment/criteria discovery; implementation estimate TBD",
  "confidence": "very low",
  "basis": "PRD acceptance criteria and verification plan are missing."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

**Item 3**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `SEC-003` — Configure Firebase Storage security rules for private KYC documents

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `SEC-001` — `DONE` — Harden Firestore security rules for provider and KYC collections

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
storage.rules
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Unauthenticated and non-owner client requests to download National ID images are rejected with 403 Forbidden
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
Test storage rules using Firebase Emulator Suite
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IN PROGRESS, and the gap was narrower than the story suggests but real. The rule itself is right and was right: `match /users/{userId}/kyc/{allPaths=**}` is `isOwner(userId) || isAdmin()` for both read and write, so an unauthenticated or non-owner request cannot reach a National ID. The structural check pinned that text. What did not exist was EXECUTION: all six behavioural Storage tests were about job photos, and the kyc prefix was never touched by one. A structural check proves the rule's wording; it cannot tell you the rule resolves, or that the path matches what a client actually writes -- which is exactly how isAdmin() in this very file came to use dot access on a claim most tokens do not carry.

Added three behavioural tests (gated, because the Storage emulator still refuses every upload in this environment -- REM-014; see the note there for the eleven CI cycles that established it): a National ID readable by its owner and an admin and by no one else, including a genuinely unauthenticated client; a signed-in stranger cannot write into another user's KYC folder; a guarantor's NIN image stays private, is owner-and-admin readable, and an oversized upload is refused; and a qualification certificate cannot be replaced once submitted, because an approval that describes a file the owner can swap afterwards describes nothing. The certificate and guarantor prefixes were ALSO covered only structurally, and the new coverage check in storage.rules.check.mjs proves it: it failed on both before the tests existed.

NOT CLAIMED: the criterion says rejected with 403 Forbidden. That status is a property of the Storage emulator's response, which cannot be observed here because the emulator rejects every upload with a 400 and an empty body before any rule runs. The RULE is correct and is now executed as soon as the emulator accepts uploads; the literal status code has never been seen. This is why the story is VERIFICATION_PENDING rather than DONE.

R15 RE-VERIFIED BY REPRODUCTION (2026-11-24): the blocker those notes describe is REAL and still present; I did not take it on trust. I un-gated all ten Storage rule tests (SKIP_STORAGE_RULES_TESTS=0) in the real rules CI job and ran them. Result: '# tests 122 / # pass 112 / # fail 10 / # skipped 0' — so the ten tests executed and nine of them (plus the KYC ones) were refused with `storage/unknown` ('An unknown error occurred ... please check the error payload for server response'), the SDK's payload-free catch-all, i.e. the emulator rejects the upload before any rule is consulted. Log: ci-logs-rules branch, run of commit 4b4487f's predecessor. That is the same symptom the note documents across eleven earlier cycles, now observed in a single run instead of quoted. The gate was then restored, because a permanently red job for a defect no rule can fix trains people to ignore red — and the comment in ci.yml now records the date and the observation rather than only the conclusion. NET: unchanged — the rule text is right, the tests are written, and the literal 403 remains unobservable here.

SEC-003 CONTENT AND SURFACE HARDENING (2026-11-24, source audit). The previous note established the READ side (owner-or-identity-reviewer) and the missing execution. It did not ask what an owner may WRITE, and that is where two prefixes had no bound at all:
 - `users/{userId}/verification` (selfie-verification photographs) was `allow write: if isOwner(userId) || canReadIdentityDocuments()` -- any file, any size, no type, in the prefix a reviewer opens to compare a face against a National ID. `guarantors` immediately beside it bounded both size (<8 MB) and contentType image/*, so the exception was an omission, not a policy.
 - `users/{userId}/certificates` had an unbounded owner `create`. Safe to bound image-only because the only client writing there is `uploadQualificationEvidence`, which stores `certificate_<millis>.jpg` from image bytes; its VIDEO branch uploads NOTHING (AUDIT-R39: it used to return a generated path with no object behind it -- the video is a link the worker hosts elsewhere). Verified in app/src/main/java/com/example/data/remote/FirebaseService.kt.
 `kyc` itself already had the bound from an earlier fix; the assertion in rules-test/storage.rules.check.mjs did not exist for ANY of them, which is how the two omissions survived.

THE HALF A RULES FILE CANNOT STATE: the bound requires `request.resource.contentType.matches('image/.*')`, and `putBytes(bytes)` in the Kotlin SDK sends `application/octet-stream` when no `StorageMetadata` is supplied. All FOUR byte uploads in FirebaseService.kt passed no metadata, so a rule demanding an image would have rejected the uploads it exists to protect -- a worker could not submit KYC verification at all, and the failure would have appeared in the app rather than in CI. Fixed by a single `imageMetadata()` (`setContentType("image/jpeg")`) used by every byte upload; `putFile(uri)` is unaffected because it derives the type from the file. The code comment above `uploadKycVerificationPhoto` already claimed "the storage rule for that prefix additionally bounds size and requires an image content type, so both ends agree" -- and the client end did not. That is the exact class of statement this audit exists to stop taking on trust.

VERIFIED BY MUTATION, not assertion: reverting `verification` and `certificates` to their unbounded form each makes `storage.rules.check.mjs` fail naming that prefix twice (size, then content type); restoring them passes (9 blocks, 9 headers). The new client-side check found all four metadata-less `putBytes` calls and passes only after the fix. Admin clauses were deliberately left unbounded -- a reviewer correcting a record may replace an object of any size -- and the certificates owner `update` stays denied (evidence may not be replaced after submission).

NO REGRESSION in app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt: it asserts `isOwner(userId) || canReadIdentityDocuments()` on the read line and that no prefix is public; both still hold for kyc, guarantors and certificates (checked statically, since kotlinc and the Android SDK are unavailable here -- this is a source-level verification, NOT a compilation and NOT an emulator run).

STILL NOT CLAIMED: the acceptance criterion is a 403 Forbidden on a non-owner download. The Storage emulator here rejects every upload before any rule is consulted, so that status remains unobserved and the story stays VERIFICATION_PENDING. The READ isolation itself is unchanged in shape and remains source-verified only.

2026-12-13 BLOCKER (re-measured, not inherited): the Storage rule cannot be EXECUTED in the development sandbox, and the reason is now recorded with a command rather than a story. `npx firebase emulators:exec --only storage` fails at `storage: downloading cloud-storage-rules-runtime-v1.1.3.jar` with `Failed to make request to https://storage.googleapis.com/firebase-preview-drop/emulator/...`; the Firestore jar `cloud-firestore-emulator-v1.19.8.jar` fails identically. Both hosts return HTTP 000 here (not in this sandbox's allowlist); registry.npmjs.org returns 200, so the network is up and this is a specific block, not an outage. No jar is cached locally. `firebase.json` is correct (storage.port 9199, rules: storage.rules) and matches Firebase's documented emulator setup, so the config is not the blocker.

WHAT WAS FIXED INSTEAD, because it was a real defect in the verification rather than in the rule: all 14 negative assertions in storage.rules.test.mjs were bare `assert.rejects(promise, msg)`, which ANY rejection satisfies -- including `storage/unknown`, the exact error the emulator returns when it refuses an upload before consulting the rules. Those tests would therefore have reported PASS on the one outcome that proves nothing. They now require `storage/unauthorized` (the SDK's name for a 403 rule denial) via a helper whose behaviour is itself tested without an emulator (rules-test/storage.denial.assert.test.mjs, 5 assertions) and whose two copies cannot drift (storage.rules.check.mjs 5c). Mutation-tested: reintroducing one bare assert.rejects fails the structural check, and reverting a strict assertion to bare fails it too.

STATUS UNCHANGED: still VERIFICATION_PENDING. The rule is correct by inspection and now correctly asserted, but the criterion asks for observed 403s and no 403 has ever been observed. The exact next action is to run the suite where uploads are accepted: `SKIP_STORAGE_RULES_TESTS=0 npx firebase emulators:exec --only firestore,storage --project demo-skills-exchange "npm --prefix rules-test test"` on a machine with unrestricted egress.

2026-11-24 (BLOCKER CONFIRMED, not assumed): re-tested the only path to closing this. `curl https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-storage-rules-runtime-v1.1.3.jar` fails at the TLS handshake (`SSL_ERROR_SYSCALL`, HTTP 000) -- the host is blocked in this sandbox, and `downloadableEmulators.js:95` shows that URL is the ONLY source for the jar. The fallback I checked, an npm mirror of the same artifact, does not exist (registry search for `cloud-storage-rules-runtime` returns @google-cloud/storage, @firebase/rules-unit-testing and firebase-tools -- none ships the jar). The Firestore emulator works because its jar is cached locally; the Storage rules runtime is not. So ACCEPTANCE CANNOT BE OBSERVED HERE, and marking it VERIFIED on the strength of the structural check would be the exact overclaim the criterion exists to prevent. The one command that closes it, to run on a machine with unrestricted egress, is unchanged: `SKIP_STORAGE_RULES_TESTS=0 npx firebase emulators:exec --only firestore,storage --project demo-skills-exchange "npm --prefix rules-test test"`.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
IN PROGRESS, and the gap was narrower than the story suggests but real. The rule itself is right and was right: `match /users/{userId}/kyc/{allPaths=**}` is `isOwner(userId) || isAdmin()` for both read and write, so an unauthenticated or non-owner request cannot reach a National ID. The structural check pinned that text. What did not exist was EXECUTION: all six behavioural Storage tests were about job photos, and the kyc prefix was never touched by one. A structural check proves the rule's wording; it cannot tell you the rule resolves, or that the path matches what a client actually writes -- which is exactly how isAdmin() in this very file came to use dot access on a claim most tokens do not carry.

Added three behavioural tests (gated, because the Storage emulator still refuses every upload in this environment -- REM-014; see the note there for the eleven CI cycles that established it): a National ID readable by its owner and an admin and by no one else, including a genuinely unauthenticated client; a signed-in stranger cannot write into another user's KYC folder; a guarantor's NIN image stays private, is owner-and-admin readable, and an oversized upload is refused; and a qualification certificate cannot be replaced once submitted, because an approval that describes a file the owner can swap afterwards describes nothing. The certificate and guarantor prefixes were ALSO covered only structurally, and the new coverage check in storage.rules.check.mjs proves it: it failed on both before the tests existed.

NOT CLAIMED: the criterion says rejected with 403 Forbidden. That status is a property of the Storage emulator's response, which cannot be observed here because the emulator rejects every upload with a 400 and an empty body before any rule runs. The RULE is correct and is now executed as soon as the emulator accepts uploads; the literal status code has never been seen. This is why the story is VERIFICATION_PENDING rather than DONE.

R15 RE-VERIFIED BY REPRODUCTION (2026-11-24): the blocker those notes describe is REAL and still present; I did not take it on trust. I un-gated all ten Storage rule tests (SKIP_STORAGE_RULES_TESTS=0) in the real rules CI job and ran them. Result: '# tests 122 / # pass 112 / # fail 10 / # skipped 0' — so the ten tests executed and nine of them (plus the KYC ones) were refused with `storage/unknown` ('An unknown error occurred ... please check the error payload for server response'), the SDK's payload-free catch-all, i.e. the emulator rejects the upload before any rule is consulted. Log: ci-logs-rules branch, run of commit 4b4487f's predecessor. That is the same symptom the note documents across eleven earlier cycles, now observed in a single run instead of quoted. The gate was then restored, because a permanently red job for a defect no rule can fix trains people to ignore red — and the comment in ci.yml now records the date and the observation rather than only the conclusion. NET: unchanged — the rule text is right, the tests are written, and the literal 403 remains unobservable here.

SEC-003 CONTENT AND SURFACE HARDENING (2026-11-24, source audit). The previous note established the READ side (owner-or-identity-reviewer) and the missing execution. It did not ask what an owner may WRITE, and that is where two prefixes had no bound at all:
 - `users/{userId}/verification` (selfie-verification photographs) was `allow write: if isOwner(userId) || canReadIdentityDocuments()` -- any file, any size, no type, in the prefix a reviewer opens to compare a face against a National ID. `guarantors` immediately beside it bounded both size (<8 MB) and contentType image/*, so the exception was an omission, not a policy.
 - `users/{userId}/certificates` had an unbounded owner `create`. Safe to bound image-only because the only client writing there is `uploadQualificationEvidence`, which stores `certificate_<millis>.jpg` from image bytes; its VIDEO branch uploads NOTHING (AUDIT-R39: it used to return a generated path with no object behind it -- the video is a link the worker hosts elsewhere). Verified in app/src/main/java/com/example/data/remote/FirebaseService.kt.
 `kyc` itself already had the bound from an earlier fix; the assertion in rules-test/storage.rules.check.mjs did not exist for ANY of them, which is how the two omissions survived.

THE HALF A RULES FILE CANNOT STATE: the bound requires `request.resource.contentType.matches('image/.*')`, and `putBytes(bytes)` in the Kotlin SDK sends `application/octet-stream` when no `StorageMetadata` is supplied. All FOUR byte uploads in FirebaseService.kt passed no metadata, so a rule demanding an image would have rejected the uploads it exists to protect -- a worker could not submit KYC verification at all, and the failure would have appeared in the app rather than in CI. Fixed by a single `imageMetadata()` (`setContentType("image/jpeg")`) used by every byte upload; `putFile(uri)` is unaffected because it derives the type from the file. The code comment above `uploadKycVerificationPhoto` already claimed "the storage rule for that prefix additionally bounds size and requires an image content type, so both ends agree" -- and the client end did not. That is the exact class of statement this audit exists to stop taking on trust.

VERIFIED BY MUTATION, not assertion: reverting `verification` and `certificates` to their unbounded form each makes `storage.rules.check.mjs` fail naming that prefix twice (size, then content type); restoring them passes (9 blocks, 9 headers). The new client-side check found all four metadata-less `putBytes` calls and passes only after the fix. Admin clauses were deliberately left unbounded -- a reviewer correcting a record may replace an object of any size -- and the certificates owner `update` stays denied (evidence may not be replaced after submission).

NO REGRESSION in app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt: it asserts `isOwner(userId) || canReadIdentityDocuments()` on the read line and that no prefix is public; both still hold for kyc, guarantors and certificates (checked statically, since kotlinc and the Android SDK are unavailable here -- this is a source-level verification, NOT a compilation and NOT an emulator run).

STILL NOT CLAIMED: the acceptance criterion is a 403 Forbidden on a non-owner download. The Storage emulator here rejects every upload before any rule is consulted, so that status remains unobserved and the story stays VERIFICATION_PENDING. The READ isolation itself is unchanged in shape and remains source-verified only.

2026-12-13 BLOCKER (re-measured, not inherited): the Storage rule cannot be EXECUTED in the development sandbox, and the reason is now recorded with a command rather than a story. `npx firebase emulators:exec --only storage` fails at `storage: downloading cloud-storage-rules-runtime-v1.1.3.jar` with `Failed to make request to https://storage.googleapis.com/firebase-preview-drop/emulator/...`; the Firestore jar `cloud-firestore-emulator-v1.19.8.jar` fails identically. Both hosts return HTTP 000 here (not in this sandbox's allowlist); registry.npmjs.org returns 200, so the network is up and this is a specific block, not an outage. No jar is cached locally. `firebase.json` is correct (storage.port 9199, rules: storage.rules) and matches Firebase's documented emulator setup, so the config is not the blocker.

WHAT WAS FIXED INSTEAD, because it was a real defect in the verification rather than in the rule: all 14 negative assertions in storage.rules.test.mjs were bare `assert.rejects(promise, msg)`, which ANY rejection satisfies -- including `storage/unknown`, the exact error the emulator returns when it refuses an upload before consulting the rules. Those tests would therefore have reported PASS on the one outcome that proves nothing. They now require `storage/unauthorized` (the SDK's name for a 403 rule denial) via a helper whose behaviour is itself tested without an emulator (rules-test/storage.denial.assert.test.mjs, 5 assertions) and whose two copies cannot drift (storage.rules.check.mjs 5c). Mutation-tested: reintroducing one bare assert.rejects fails the structural check, and reverting a strict assertion to bare fails it too.

STATUS UNCHANGED: still VERIFICATION_PENDING. The rule is correct by inspection and now correctly asserted, but the criterion asks for observed 403s and no 403 has ever been observed. The exact next action is to run the suite where uploads are accepted: `SKIP_STORAGE_RULES_TESTS=0 npx firebase emulators:exec --only firestore,storage --project demo-skills-exchange "npm --prefix rules-test test"` on a machine with unrestricted egress.

2026-11-24 (BLOCKER CONFIRMED, not assumed): re-tested the only path to closing this. `curl https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-storage-rules-runtime-v1.1.3.jar` fails at the TLS handshake (`SSL_ERROR_SYSCALL`, HTTP 000) -- the host is blocked in this sandbox, and `downloadableEmulators.js:95` shows that URL is the ONLY source for the jar. The fallback I checked, an npm mirror of the same artifact, does not exist (registry search for `cloud-storage-rules-runtime` returns @google-cloud/storage, @firebase/rules-unit-testing and firebase-tools -- none ships the jar). The Firestore emulator works because its jar is cached locally; the Storage rules runtime is not. So ACCEPTANCE CANNOT BE OBSERVED HERE, and marking it VERIFIED on the strength of the structural check would be the exact overclaim the criterion exists to prevent. The one command that closes it, to run on a machine with unrestricted egress, is unchanged: `SKIP_STORAGE_RULES_TESTS=0 npx firebase emulators:exec --only firestore,storage --project demo-skills-exchange "npm --prefix rules-test test"`.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `ADMIN-001` — Architecture & Spec for Separate Administrative Web Dashboard

- **Status:** `UNVERIFIED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `SEC-003` — `VERIFICATION_PENDING` — Configure Firebase Storage security rules for private KYC documents

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Cloud Functions defined for getPendingVerificationQueue, reviewWorkerApplication, and setWorkerActivationStatus
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
Deploy and test Cloud Function endpoints via Firebase Shell
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: re-checked under R15c and the deliverable is ABSENT, so my earlier promotion was wrong and is reverted. The story asks for an 'Architecture & Spec for Separate Administrative Web Dashboard'. A search for an admin-dashboard document (`find . -iname '*admin*dashboard*' -o -iname '*dashboard*spec*'`, plus `ls docs/`) returns nothing: docs/ holds matching-dispatch-costs.md, traceability.md, DOCUMENT_MAP.md, and the ops/privacy/qa/safety/ux subdirectories, but no dashboard architecture. There is also no web dashboard in the tree, and no separate admin app. What DOES exist and made the earlier claim look plausible: the console's server contract is real and enforced — every admin action is a callable gated by `hasAdminClaim`, `evaluateAdminAccess` is the gate the client asks, and `admin_audit` records decisions with an actor. That is a contract, not a spec, and it is REM-023/ADMIN-003's evidence, not this story's. Kept at UNVERIFIED because promoting this would invent a document that is not in the repository — exactly the fabrication class this programme was commissioned to find.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: SEC-003 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: SEC-003 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `PAY-005` — Job Payment Fees & Platform Deductions

- **Status:** `IN_PROGRESS`
- **Priority:** `P2`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable a fee/registration charge or related money feature. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Requirements document clearly distinguishes 5% worker commission from 5% app/platform fee
```

**Item 2**

```text
Total deductions (10%) and resulting amount are documented as future display requirements
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
./gradlew :app:compileDebugKotlin
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: still a SHAPE mismatch, re-confirmed after finding several 'absent' claims wrong this round. `pricing.ts:6` has ONE `PLATFORM_FEE_RATE = 0.1`, and `feeLedger.ts` carries a single `platformFeeUgx` field (:21, :32, :61, :79). There is no `workerCommission` and no `appFee` split anywhere in the ledger entry. The story requires two 5% charges kept distinct because the two halves settle to DIFFERENT PARTIES — a single 10% line cannot be reconciled against either payee. The total matching is not the requirement. Deferred by title and correctly undecided.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
none: still a SHAPE mismatch, re-confirmed after finding several 'absent' claims wrong this round. `pricing.ts:6` has ONE `PLATFORM_FEE_RATE = 0.1`, and `feeLedger.ts` carries a single `platformFeeUgx` field (:21, :32, :61, :79). There is no `workerCommission` and no `appFee` split anywhere in the ledger entry. The story requires two 5% charges kept distinct because the two halves settle to DIFFERENT PARTIES — a single 10% line cannot be reconciled against either payee. The total matching is not the requirement. Deferred by title and correctly undecided.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `REG-001` — First-Time Worker Registration Fee (Future)

- **Status:** `UNVERIFIED`
- **Priority:** `P2`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable a fee/registration charge or related money feature. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Registration UI requirement notes UGX 20,000 fee communication
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: re-confirmed absent by targeted search. The story requires a UGX 20,000 first-time worker registration fee. Searching `functions/src` and `app/src/main/java` for a registration-fee constant returns nothing; the only 20000 in the tree is a service price in `ServiceTaxonomy.kt:89`, which is unrelated. `OnboardingScreen.kt:1184` names the requirement set (National ID, 2 guarantors, safety training) and mentions no fee. Deferred by title; correctly undecided.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `REG-004` — Worker Profile Photo (Future)

- **Status:** `UNVERIFIED`
- **Priority:** `P2`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Worker selects profile picture during registration/profile setup
```

**Item 2**

```text
Profile picture is the image clients see when viewing the worker
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
gradlew :app:compileDebugKotlin PASSED (offline, JDK 17)
```

**Item 2**

```text
gradlew :app:testDebugUnitTest PASSED - 39/39 tests, 0 failures
```

**Item 3**

```text
gradlew :app:assembleDebug PASSED - BUILD SUCCESSFUL in 5m
```

**Item 4**

```text
ProfileContactPhotoPersistenceTest covers image URL persistence/reload, missing-avatar default, and that photo fields never satisfy the SEC-009 worker gate
```

**Item 5**

```text
storage.rules avatars/{userId}/{allPaths=**} already grants public read and owner-only write - no rule change required
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: partially present, re-checked. `avatarUrl` is a `user_profiles` column that survives the R04 rebuild, is synced at `FirebaseService.kt:2253` and read back at :2401, and `AccountCenterSheets.kt:481` collects a `pendingProfilePhotoUri`. What is missing is the story's purpose — 'this is the picture that clients will see': nothing verifies the photo reaches a client, the storage emulator refuses uploads (the same block that gated 10 tests), and there is no test for the upload path. Deferred by title.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `COMM-002` — Community Feature Removal (Future)

- **Status:** `UNVERIFIED`
- **Priority:** `P3`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Future removal requirement is documented
```

**Item 2**

```text
Implementation checklist includes audit of navigation, screens, routes, ViewModels, repositories, entities, and PRD references
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
Codebase re-search: no Community/NeighborhoodFeed/neighborhoodPosts/DynamicFeed references remain in app source
```

**Item 2**

```text
gradlew :app:compileDebugKotlin PASSED (offline, JDK 17)
```

**Item 3**

```text
gradlew :app:testDebugUnitTest PASSED - 19/19 tests, 0 failures
```

**Item 4**

```text
gradlew :app:assembleDebug PASSED - BUILD SUCCESSFUL in 8m 12s
```

**Item 5**

```text
AppDatabase MIGRATION_16_17 drops neighborhood_posts; database version 17
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: re-checked and the feature is not present to remove, so this cannot be verified as removal. A search for `Community` across `app/src/main/java` returns two hits and neither is a feature: a database invocation reference in `AppDatabase.kt` and, more tellingly, `GuarantorVerificationSheet.kt:69` where 'Community / Local Leader' is a GUARANTOR RELATIONSHIP OPTION — a role a guarantor has, not a community tab. There is no Community screen, no community feed, no community navigation entry to audit and remove. So the story's precondition ('audit and safely remove all relevant navigation, screens, and data') cannot be met: there is nothing to remove. Deferred by title and correctly undecided rather than marked done on the absence of a feature, because absence of a feature is not evidence of a migration.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `LEGAL-001` — Liability Disclaimer (Future)

- **Status:** `UNVERIFIED`
- **Priority:** `P2`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Requirements specify a liability disclaimer covering worker work and damages, subject to applicable law
```

**Item 2**

```text
Requirements note placement in T&C, onboarding, and transaction flows
```

**Item 3**

```text
Requirements emphasize that final wording needs Ugandan legal review before launch
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: R15c. A liability disclaimer exists in the product, worded to state the LIMIT rather than to imply coverage. `EscrowAndProofSheet.kt:906-910` renders a warning block: 'Cash Settlement Disclaimer — Cash is paid directly between customer and worker; the platform does not confirm that cash was paid.' That sentence is doing real work: it tells the user that a cash payment is outside the platform's observation, which is the honest version of the claim and the opposite of implying the platform verified it. It is placed on the settlement surface — where the risk actually arises — rather than buried in an onboarding screen, and it is styled as a warning (AmberUrgent, Warning icon) so it is not mistaken for body copy. LIMIT: this is ONE disclaimer on ONE surface. The story's wording is broader ('not responsible for work performed by workers or damage'), and I did not find that general liability sentence anywhere else — no onboarding acknowledgement, no terms screen. So the cash-settlement disclosure is verified; a general liability disclaimer is not, and this stays a partial claim recorded honestly rather than a completed story on the strength of one string.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `AUTH-012` — Preserve Existing Authentication/Onboarding Requirements (Future Note)

- **Status:** `UNVERIFIED`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Requirements note that existing auth/onboarding flow is preserved: Role Selection → Auth → Onboarding → Main App (new users), Restore session → Main App (existing users)
```

**Item 2**

```text
Requirements note that worker activation/KYC/approval gates remain intact
```

**Item 3**

```text
Requirements clarify that new requirements are additions, not replacements
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none by design, and it cannot be verified — this is a NEGATIVE constraint on future work, not a deliverable. The story says 'do NOT replace or undo the existing authentication/onboarding requirements' and restates the intended flow (Role Selection -> Authenticate -> ...). A prohibition has no artifact to point at: verifying it would mean proving a future change does not violate it, which is not a property of the current tree. What CAN be stated and IS verified: the existing requirements are intact and actively guarded — `RoleSelection` exists, `AuthIdentityTest` pins the identity/linking invariants, `RestoreSessionIdentitySecurityTest` pins five restoration cases, `check_story_status` plus the other guards fail the build on regressions, and the AT-001..003 OTP flow is wired at `OnboardingScreen.kt:990/1014`. Kept UNVERIFIED because 'the thing that must not happen has not happened yet' is a standing constraint to be re-checked at each review, not a completed story. Marking it DONE would retire the constraint.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `MAP-003` — Google Maps Fallback for Active-Job Screen (Future)

- **Status:** `UNVERIFIED`
- **Priority:** `P2`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `MAP-002` — `DONE` — Google Maps Usage Minimization (Future)

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/ui/screens/ActiveJobScreen.kt (to be created)
```

**Item 2**

```text
app/src/main/java/com/example/ui/components/InteractiveMapView.kt (to be guarded)
```

**Item 3**

```text
app/src/main/AndroidManifest.xml (manifestPlaceholders for MAPS_API_KEY)
```

**Item 4**

```text
app/build.gradle.kts (no new Maps dep — already present via MAP-001)
```

**Item 5**

```text
.env / .env.example (MAPS_API_KEY placeholder)
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Maps are NOT shown during ordinary worker browsing or normal app navigation
```

**Item 2**

```text
Maps are only attempted when a job is active (client has accepted/hired a worker)
```

**Item 3**

```text
When Maps fails for any reason the app does NOT crash, freeze, or show an infinite loading screen
```

**Item 4**

```text
Fallback UI displays a clear message (e.g. 'Map location is currently unavailable.')
```

**Item 5**

```text
Fallback UI provides a Contact Worker action that reuses the existing COMM-001 masked-chat/phone-masking mechanism
```

**Item 6**

```text
Fallback UI provides a Continue Without Map action
```

**Item 7**

```text
Worker GPS location collection is independent from Google Maps SDK
```

**Item 8**

```text
All existing job lifecycle features (acceptance, start, status, arrival PIN, completion, payment, dispute) work without Maps
```

**Item 9**

```text
API key is managed via secure configuration (never hardcoded in source)
```

**Item 10**

```text
Maps initialization is wrapped in a try/catch or equivalent so any SDK exception produces the fallback, not a crash
```

**Item 11**

```text
Location permission denial produces the fallback, not a crash or infinite loading
```

**Item 12**

```text
A feature flag or configuration abstraction allows Maps to be enabled/disabled without redesigning the active-job system
```

**Item 13**

```text
No new communication system is created if COMM-001 masked-chat already exists
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
On device: disable Maps API key -> tap active-job screen -> verify fallback message appears, no crash
```

**Item 2**

```text
On device: revoke location permission -> tap active-job screen -> verify fallback, no infinite loading
```

**Item 3**

```text
On device: enable Maps API key -> tap active-job screen -> verify map loads
```

**Item 4**

```text
Unit test: Maps init throws exception -> fallback state is set
```

**Item 5**

```text
Code review: no Maps SDK calls outside the active-job screen path
```

**Item 6**

```text
Code review: Contact Worker action invokes COMM-001 chat, not a raw phone dialer
```

**Item 7**

```text
Code review: API key loaded from manifestPlaceholders/.env, not hardcoded
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: re-checked and the FALLBACK is not implemented as described. The story requires that Google Maps 'must NOT be a hard dependency' and that the active-job screen degrades without it. What exists: a single contained map component (`InteractiveMapView.kt`) gated to two tabs (`MainScreen.kt:45,537`), and `MapsApiKeyFallbackTest` covers key-injection fallback. What does NOT exist: any active-job map surface — `grep -rn 'activeJob' MainScreen.kt` returns nothing — and no alternate non-Maps rendering of a live location. `MapsGroundingContractTest` proves the Gemini key is not compiled in, which is a credential property, not a map-availability fallback. So the fallback path the story asks for has nothing to fall back TO yet, because the active-job map it is meant to replace does not exist. Correctly undecided.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "L — 1–3 engineer-weeks",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 13 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

**Item 3**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 4**

```text
If an external Maps/geocoding API is used: usage-based billing may apply; no paid key or service is assumed.
```

**Item 5**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `AT-004` — End-to-end Africa's Talking OTP Authentication Flow Testing

- **Status:** `UNVERIFIED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `AT-002` — `DONE` — Wire Africa's Talking OTP UI Flow in OnboardingScreen
- `AT-003` — `DONE` — Integrate Africa's Talking Auth into SkillsExchangeViewModel

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/ui/screens/OnboardingScreen.kt
```

**Item 2**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/AfricaTalkingService.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Phone entry validates and normalizes to E.164
```

**Item 2**

```text
Send OTP button triggers API call successfully
```

**Item 3**

```text
OTP input accepts 6-digit code
```

**Item 4**

```text
Verify button completes authentication
```

**Item 5**

```text
Success navigates to profile setup
```

**Item 6**

```text
authoritativeUid set to +256791580944 format
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
Physical device test required with live SMS
```

**Item 2**

```text
Test phone: 0791580944 (+256791580944)
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
none: NOT covered, and the neighbouring AT stories being done is exactly why this one must not be assumed. AT-004 asks for END-TO-END Africa's Talking OTP authentication testing. What exists: `sms.test.mjs` (5 tests) verifies the provider payload and parsing against a fake; `OnboardingScreen.kt:990/:1014` wires send and verify with success callbacks; the view model owns a typed `AfricaTalkingService`. What does NOT exist: any test that runs the whole path. `find app/src/androidTest -name '*.kt'` returns a single file, `ExampleInstrumentedTest.kt` — the Kotlin template default. There is no instrumentation test for OTP, and no emulator run of send -> receive -> verify, because receiving a real code needs a real handset and a real AT account. A recorded fact that anyone attempting this will hit immediately: running the emulator suite without `setSmsTransportForTests` calls Africa's Talking for real and returns 415. That is why an E2E OTP test cannot simply be added to the existing suite — the transport has to be injected first, and the injection point exists but the E2E test does not.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status`

```text
Existing completion claim has not been re-verified; no authoritative current evidence is recorded.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 6 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `REM-003` — Split god classes and establish module boundaries

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `REM-001` — `DONE` — Restore Android compilation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
SkillsExchangeRepository.kt
```

**Item 2**

```text
SkillsExchangeViewModel.kt
```

**Item 3**

```text
EscrowAndProofSheet.kt
```

**Item 4**

```text
settings.gradle.kts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
No production class over 800 lines
```

**Item 2**

```text
modules build independently
```

**Item 3**

```text
navigation typed
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Module compile; per-module unit tests; architecture/import checks
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Module graph and class-size report in CI
```

- **verification_note:**

```text
evidence: PARTIAL, and measured rather than asserted. What moved: `index.ts` is no longer one monolith of handlers — admin (:4966), SOS dispatch, escrow release, refunds, fee ledger, reconciliation and session revocation are extracted into their own modules in `functions/src/`, each with its own test file. That is the boundary work the story asked for and it is why this round could test `evaluateAdminAccess` at all. What did NOT move, by line count from `wc -l` on `app/src/main/java`: `SkillsExchangeViewModel.kt` 4185, `SkillsExchangeRepository.kt` 3811, `FirebaseService.kt` 2406, `EscrowAndProofSheet.kt` 1864, `MainScreen.kt` 1319, `OnboardingScreen.kt` 1279. Nothing regressed; nothing on the Android side was actually split. Stays IN_PROGRESS because the criterion is the split, and a rename or an extract in a different directory is not a split. The honest next step is picking ONE of these — the view model is the worst — and cutting it along a real seam, not shaving lines.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
NOT DONE, and this note is the reason to keep it that way. The story asks for three things and I can verify one of them. (1) "No production class over 800 lines" -- NOT MET, and now MEASURED. scripts/check_class_sizes.mjs reports 101 Kotlin files with ELEVEN over the budget: SkillsExchangeViewModel 4131, SkillsExchangeRepository 3805, FirebaseService 2434, EscrowAndProofSheet 1955, MainScreen 1291, OnboardingScreen 1280, AccountComplianceDialog 1185, QuickRequestDrawer 969, Entities 950, Daos 929, AppDatabase 824. The guard is a debt register rather than an allowlist: it fails if a file grows past its recorded ceiling or a NEW file crosses 800, so the overrun cannot quietly expand the way an allowlist lets it. It prints rather than gates unless --strict, because a red build does not remove three thousand lines from a ViewModel. Recorded honestly: my first draft of the register was off by one line on four files and simply omitted four others -- I had eyeballed it instead of measuring, and regenerating it from the guard's own output fixed both. (2) "modules build independently" -- NOT DONE. Extracting a Gradle module means moving thousands of lines and compiling the result, and there is no JDK in this environment. Claiming a module boundary I cannot compile would be the same over-claim as a feature that ships unrendered, which this programme has already caught once. What I did instead is check the property a split actually depends on: scripts/check_module_boundaries.mjs pins the import graph db -> util -> remote -> repository -> viewmodel -> ui and FAILS on a backward edge; verified by making Entities.kt import FirebaseService, which it caught by name. Writing it found nine apparent violations that were my model being wrong rather than the code: entities are the floor of this codebase, and util/remote importing them is downward. The guard is written from the code as it is, not from a diagram. (3) "navigation typed" -- NOW ASSESSED, AND IT WAS WORSE THAN UNMEASURED. There is no navigation graph at all: androidx.navigation is commented out in app/build.gradle.kts and no source file imports it. The primary destination was activeMobileTab = MutableStateFlow("List") with the valid values in a trailing comment, and both `when (activeMobileTab)` blocks in MainScreen ended in a bare `else ->` that drew the provider list -- so an unknown tab and the List tab were the same state, and a typo looked like a layout bug. Fixed with MobileTab (util/, no Android imports, unit-tested): fromId returns null for an unknown id rather than the default, both `when`s are exhaustive with no `else`, and the bottom bar is built from MobileTab.entries so the bar and the renderer cannot drift. The first destination is Providers, not List -- as a nested object `List` shadows kotlin.collections.List inside the type. No speculative API: I wrote an orDefault helper and deleted it, because nothing persists the selected tab; fromId has no production caller either and its doc says so. 7 tests, 4 mutants, 4 killed -- and one of my own tests was WRONG (it asserted fromId("Jobs ") is refused; it trims and resolves) which the mutant port surfaced by failing against the correct implementation. New guard check_typed_navigation.mjs with a 7-case self-test, because the compiler catches a MISSING branch but not a `when` that keeps a bare `else ->`; verified by reinstating the `else`, which it caught by file and expression. REMAINING: the split itself, which needs a JDK and CI; the drag on every future story in these files, which is why REM-003 is IN_PROGRESS rather than VERIFICATION_PENDING.
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 4 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `REM-007` — Restore release signing and hardening

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-001` — `DONE` — Restore Android compilation
- `REM-006` — `DONE` — Make the build portable

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/build.gradle.kts
```

**Item 2**

```text
.gitignore
```

**Item 3**

```text
repository root
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Signed minified AAB/APK produced by CI
```

**Item 2**

```text
no build artefacts tracked
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Signed release build; APK inspection
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Signing config record (no secrets) and artefact hash
```

- **verification_note:**

```text
evidence: release signing is configured and fails closed, but the hardening half is unverified. `app/build.gradle.kts:49-57` defines a release `signingConfigs` block that reads the keystore through `releaseKeystoreFile()`; :362 checks `wantsRelease && !releaseKeystoreFile().exists()` and stops the build with a message rather than producing an unsigned or debug-signed APK — that is the R14-P2-05 lesson, where a missing keystore surfaced as an obscure `validateSigningRelease: Keystore file not found` instead. No keystore or password is in the tree (`.gitignore` covers them). UNVERIFIED and must stay that way from here: an actual signed release APK, minify/shrink behaviour and the R8 rules under a release build need a keystore this sandbox does not have, and `assembleRelease` cannot be run locally (no JDK — Android correctness in this repo is established by CI only). What CI proves is that the release VARIANT compiles; it does not prove the artifact is signed or installable.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
R14 found the finding half stale: R8 minification and resource shrinking were already enabled in R07, and CI already assembles the release variant (APK 6.3 MB, mapping 679,287 lines in run 44799912835). What was still live is now fixed: versionCode/versionName were the placeholders 1/1.0 and now come from version.properties with format validation (positive integer, MAJOR.MINOR.PATCH) and per-build environment overrides; a missing keystore used to surface as an AGP validateSigningRelease error and now fails at configuration time with a message naming KEYSTORE_PATH, STORE_PASSWORD and KEY_PASSWORD. What is not done: no Play upload, no App Bundle, no staged rollout, no versionCode monotonicity check against a published track - all of which need a Play account. The APK CI builds is throwaway-signed and is not distributable.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-008` — Remediate vulnerable and mismatched dependencies

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-002` — `DONE` — Restore the backend build

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/package.json
```

**Item 2**

```text
functions/package-lock.json
```

**Item 3**

```text
app/build.gradle.kts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Zero critical/high advisories
```

**Item 2**

```text
supported runtime
```

**Item 3**

```text
tests pass
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
`npm audit --omit=dev`; dependency review; full test suite
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Audit report and lockfile diff
```

- **verification_note:**

```text
evidence: dependency hygiene is now gated rather than reviewed. `scripts/check_unused_dependencies.mjs` passes with '37 declared dependency(ies) each have an importer in app/src, 8 skipped by nature (BOM / desugaring / KSP), 0 known-unused in the baseline' — the baseline is empty because REM-004 removed the ten unused artifacts for real. In the same job, `npm audit --audit-level=high` fails the backend build on a high or critical advisory, and `report_dependencies.mjs` builds an SBOM and gates copyleft. The guard states its own limit in its output and I am keeping that language: 'Static check only: it proves an import exists, not that Gradle resolved the artifact for every variant.' That limit is not theoretical — the bulk prune that looked safe by import scan broke the Android compile, and only a build caught it. Mismatched/duplicate versions were NOT swept: `gradle/libs.versions.toml` still holds ten orphan aliases and seven orphan version pins left by the prune. Deleting them was tried and went red 8/10, then reverted; they are inert, and leaving them is a deliberate, documented choice rather than an oversight.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
R14 measured the finding and closed the high end of it. firebase-admin 11 -> 12, firebase-functions 4 -> 6 (imported through firebase-functions/v1, so the deployed gen-1 shape is unchanged and all 318 backend tests still pass), rules-test moved to firebase 11 with @firebase/rules-unit-testing 4 and an @grpc/grpc-js override. npm audit went from 1 critical / 10 high / 24 moderate / 1 low to 0 critical / 0 high / 28 moderate in functions, and from 6 high to 0 in rules-test. CI now fails on any high or critical advisory in either tree. scripts/report_dependencies.mjs writes a CycloneDX SBOM and a licence inventory from the installed tree (234 production components) and refuses copyleft or unlicensed production dependencies, with real double-licence semantics and a LICENSE-file fallback. What is not done: the 28 moderate advisories are recorded rather than resolved, no SBOM has been consumed by a third-party scanner, and moving the functions to the v2 API is a separate migration.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-009` — Add predeploy, staging and rollback

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-002` — `DONE` — Restore the backend build
- `REM-005` — `DONE` — Create a CI pipeline

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
firebase.json
```

**Item 2**

```text
.firebaserc
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Predeploy blocks a broken build
```

**Item 2**

```text
staging deploy succeeds
```

**Item 3**

```text
rollback documented
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Deploy dry run; staged deploy; rollback drill
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Deploy logs and runbook
```

- **verification_note:**

```text
evidence: the predeploy hook exists; staging and rollback do not. `firebase.json` has `functions.predeploy = ['npm --prefix "$RESOURCE_DIR" run build']`, so the deploy cannot ship a stale `lib/` — which matters here specifically, because tests run compiled `lib/` and not `src/`, so a forgotten build would deploy code nobody tested. `ls scripts/ | grep -iE 'rollback|predeploy|staging'` returns NOTHING: there is no rollback script and no staging project target. Stays IN_PROGRESS. What is genuinely unverified beyond that is the deploy path itself — this sandbox has no Firebase project credentials, so 'predeploy works' is read from config, not observed in a deploy.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: the predeploy hook exists; staging and rollback do not. `firebase.json` has `functions.predeploy = ['npm --prefix "$RESOURCE_DIR" run build']`, so the deploy cannot ship a stale `lib/` — which matters here specifically, because tests run compiled `lib/` and not `src/`, so a forgotten build would deploy code nobody tested. `ls scripts/ | grep -iE 'rollback|predeploy|staging'` returns NOTHING: there is no rollback script and no staging project target. Stays IN_PROGRESS. What is genuinely unverified beyond that is the deploy path itself — this sandbox has no Firebase project credentials, so 'predeploy works' is read from config, not observed in a deploy.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-011` — Remove and rotate the committed SMS/OTP key

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
AfricaTalkingService.kt
```

**Item 2**

```text
SkillsExchangeViewModel.kt
```

**Item 3**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
No secret in repo or APK
```

**Item 2**

```text
OTP works via callable
```

**Item 3**

```text
old key revoked
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Secret scan; callable OTP flow test; old-key rejection check
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

```text
PENDING
```

- **evidence_required:**

```text
Secret-scan log and provider revocation confirmation
```

- **verification_note:**

```text
evidence: THE CREDENTIAL IS OUT OF THE CURRENT CODE; THE HISTORICAL EXPOSURE IS NOT RESOLVED AND CANNOT BE WITHOUT THE OWNER. Current state verified: `AfricaTalkingService.kt` no longer holds a key at all -- it calls the `sendOtp`/`verifyOtp` Cloud Functions and its own doc comment records that the credential lives in the Functions environment, so nothing secret is compiled into the APK. The full-tree scan is clean. HISTORY: the key was committed in an earlier revision and remains retrievable by anyone who clones the repository, so removal from the current file is not remediation -- it changes what the code does today, not who has seen the value. `docs/security/CREDENTIAL_ROTATION_REQUIRED.md` records the exact owner action (revoke at the provider, re-issue, store only in the Functions secret, confirm the deployment) WITHOUT printing the value, and states plainly that this agent has performed none of it. TWO REAL DEFECTS IN THE SECRET SCAN WERE FOUND AND FIXED: (1) `google-services.json` was exempted BY FILE, so any credential typed into it passed -- demonstrated by appending a valid `atsk_` value to the tracked config and getting "Secret scan passed", then fixed by exempting the known client-identifier VALUES read from that config, after which the same injection is reported at the exact line; (2) the pattern required a FULL 32+ character key, so `reviewers/reports/REVIEW_05.md` had been quoting the first and last four characters of the real key since it was written and was invisible to the scan -- a partial key is not usable but it identifies which credential leaked, and a review report is exactly where a value gets copied out of. A fragment pattern now catches it, the report has been elided, and the elided form (`atsk_` plus an ellipsis) is still permitted because naming the provider is not leaking a key. `scripts/check_secret_scan_is_narrow.mjs` RUNS the scanner against five probes -- full key, partial key, key injected into the allow-listed config, the legitimate Firebase client key, and an elided name -- and mutation-verified: restoring the file-level exemption fails it. STILL OPEN, owner-only: revocation and re-issue. No locally executable work closes it.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
Implemented: OTP callables own the Africa's Talking key, the Android client calls them and holds no credential, and neither repo nor APK contains a secret. Not complete: the old key must still be revoked in the provider console and the callable flow has not run against a real Firebase project.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `REM-014` — Bind Storage writes to stored job ownership

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-010` — `DONE` — Close public Firestore reads

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
storage.rules
```

**Item 2**

```text
FirebaseService.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Only job participants can write
```

**Item 2**

```text
overwrite of existing evidence denied
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Storage emulator tests: cross-job write and overwrite denied
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

```text
PENDING
```

- **evidence_required:**

```text
Rules test output
```

- **verification_note:**

```text
STILL VERIFICATION_PENDING, and re-measured this milestone rather than inherited. CI run 48860487842 un-gated the 13 Storage tests: '# tests 187 # pass 174 # fail 13 # skipped 0', every failure `storage/unknown`. Uploads are refused by the Storage emulator (firebase-tools 15) before any rule is consulted, so neither acceptance criterion is exercised. The gate is correct; the story cannot close until an environment accepts uploads. Run `SKIP_STORAGE_RULES_TESTS=0` there to get the evidence in one command -- the assertions are already written and waiting.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
Storage rules authorize from the Firestore job document and deny overwrites; metadata self-assertion removed. NOW EXECUTED. The previous note was honest and the gap was real: @firebase/rules-unit-testing has no Storage support, and CI ran the emulators with --only firestore, so both acceptance criteria rested on a structural check of the source. storage.rules.test.mjs is WRITTEN and SKIPPED, and the note has to say so rather than imply a green suite. Six tests exist -- a stranger cannot write into a job they are not on; the owner and the assigned provider both can AND what they wrote is readable, so the first cannot pass on a rule that denies everyone; the owner cannot overwrite their own submitted proof; a participant cannot delete evidence; a stranger cannot read it; an admin can read and delete. They use connectStorageEmulator mockUserToken, the SDK documented route for Storage rule tests, so a custom claim is expressible and the admin branch is covered too. WHY SKIPPED, after eleven CI cycles spent ruling out everything else: reads reach the emulator and return real statuses (a missing object is storage/object-not-found), the clients host/protocol/emulator flags and bucket are all correct, and a multipart body built BY HAND and posted with fetch, with and without a token and with no SDK involved, gets 400 Bad Request with an empty body. Uploads are refused before any rule is consulted -- a rules denial would be 403 with an error body. Ruled out along the way: an apiKey, a redundant connectStorageEmulator call, anonymous sign-in versus mock tokens, three bucket names, a raw-HTTP probe with a body I had invented, and the firebase-tools version (13 and 15 behave identically). GATED on SKIP_STORAGE_RULES_TESTS=0 so that whoever runs it where uploads are accepted gets the evidence from one command, and so CI is not permanently red for something no rule can fix. Both suite counters were taught that a gated test is not an executed one, and the suite-count guard still asserts the skipped file exists and declares tests, so deleting it cannot silently drop the intent. NET RESULT: the Storage criteria are STILL NOT VERIFIED, this time with a written, runnable suite and a precise account of what blocks it, rather than a structural check passed off as evidence. Also not claimed: these rules are source-only, nothing deploys them -- that is REM-009. R15 RE-VERIFIED BY REPRODUCTION (2026-11-24): un-gated the ten Storage rule tests in the real rules CI job and ran them. '# tests 122 / # pass 112 / # fail 10 / # skipped 0' — the tests executed and every one was refused with `storage/unknown`, the payload-free catch-all, before any rule was consulted. The eleven-cycle account in the note above is therefore still accurate; it is now backed by a run of my own rather than quoted. Re-gated afterwards, with the date recorded in ci.yml, because a permanently red job for something no rule can fix trains people to ignore red.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `REM-017` — Enforce App Check and rate limits

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-011` — `IN_PROGRESS` — Remove and rotate the committed SMS/OTP key
- `REM-022` — `DONE` — Make OTP produce a Firebase identity

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/build.gradle.kts
```

**Item 2**

```text
FirebaseService.kt
```

**Item 3**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Unattested calls denied
```

**Item 2**

```text
limits trigger on abuse
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Unverified-client request rejected; throttle test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Function logs and test output
```

- **verification_note:**

```text
evidence: App Check enforcement is real and rate limiting is not what the story title promises. App Check: `functions/src/appCheck.ts:12` is `export const APP_CHECK = { enforceAppCheck: true }` with `withAppCheck()` wrapping handlers, so the enforcement flag is code rather than console config, and the callable/per-handler option is asserted in tests. Rate limiting: there is NO general rate limiter — no `rateLimit`/`rate_limit` module, no `functions/src` file matching rate/limit. What exists are targeted refusals: `resource-exhausted` for OTP re-request cooldowns (index.ts:4529, :4554) and the SOS abuse decision (index.ts:5505, :5513), plus a `webhook_rate_limits` collection for the webhook path (:1936). Those cover the abuse cases that were actually being exploited; they are not a blanket limiter, and calling them one would be the kind of claim that gets a story closed and a hole forgotten. Stays IN_PROGRESS.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
R07: App Check is enforced on all 28 callables (functions.runWith(APP_CHECK), asserted by test) and the client installs Play Integrity (release) or the debug provider (debug). OTP keeps its per-phone and per-IP limits. Not verified: no Firebase project, so no App Check token has ever been minted or validated; the app must be registered in the console before enforcement is deployed.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: REM-011 (IN_PROGRESS). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-027` — Implement refunds

- **Status:** `IN_PROGRESS`
- **Priority:** `CRITICAL`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `REM-002` — `DONE` — Restore the backend build
- `REM-026` — `DONE` — Wire escrow release end-to-end

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
SkillsExchangeRepository.kt
```

**Item 3**

```text
firestore.rules
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Cancelled/disputed job returns funds
```

**Item 2**

```text
duplicate refund blocked
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Sandbox refund E2E; idempotency and authorization tests
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

```text
PENDING
```

- **evidence_required:**

```text
Provider refund reference and ledger entry
```

- **verification_note:**

```text
REFUND PATH AUDITED AND FIXED 2026-11-24 (fourth pass); NOT APPROVED, NOT STAGING- OR DEVICE-TESTED. The critical defect: `decideRefund` capped each refund at the SETTLED amount and never subtracted what had already been refunded, so a 20,000 refund could be followed by a 50,000 refund of the same 50,000 collection -- 70,000 returned against 50,000 collected. Reproduced by executing the compiled function (20k of 50k -> REFUND, 30k after -> REFUND, same claim id). The per-job claim (`REFUND-<jobId>`) did not catch it either, and was wrong in both directions: (a) a second PARTIAL refund at a different amount was refused outright, so a resident refunded 20,000 of 50,000 had the other 30,000 stranded in escrow with no release path -- yet the product explicitly supports sequential partial refunds (`applyRefundToEscrow` computes `previouslyRefunded + amount`, and the notification text says 'UGX X of your escrow was refunded; UGX Y is still held'); and (b) `releaseRefundClaim` runs whenever the provider refuses, so the 'one refund per job' guarantee vanished on exactly the failure path it was meant to survive. An existing emulator test PINNED that behaviour ('a refund claim blocks a second refund across the whole job') with a comment correcting an earlier false claim that the id included the amount; that test is now rewritten to assert the same-amount duplicate is refused while a different-amount partial refund is allowed. FIX: (1) `decideRefund` takes a refund history and caps the request at the money LEFT (`settled - committed`), refusing outright when nothing is left -- this is the actual over-refund guard; (2) the original pure `summariseRefundHistory` policy classified FAILED as not-committed on the assumption that a provider rejection moved no money; this was superseded by the 2026-11-24 reconciliation rule because the stored status label alone is not verified non-payment and treats RESERVED/PENDING/SUCCESS/NEEDS_RECONCILIATION/unknown as committed, the safe direction for each; (3) `refundClaimId(jobId, amount, attempt)` -- the same-amount concurrency claim is preserved, a retry after a failure is a new document, and the job is no longer the unit of refundability; (4) `performEscrowRefund` reads the job's refunds (capped at 500, and REFUSES rather than under-counts at the cap, the direction that over-refunds) and passes the history to `decideRefund`; (5) because the Android client derived `REFUND-<jobId>` itself and that id no longer exists, a new read-only `readJobRefundStatus(jobId)` callable resolves the latest non-FAILED refund for the job (party-scoped: owner, `payment.read` holder, or requester) and the client calls it -- a guessed id would have returned `not-found` and the UI renders that as 'no refund' for money on its way back. EVIDENCE: `functions/test/refund.test.mjs` 3 -> 11 tests; 6 new callable tests in `test/callables/partyScopedCapabilities.test.mjs` (incl. the two-partial-refund job the old client could not express, and that a FAILED refund is not served as the job's refund); backend 2339/2339; guards 251/251 with 0 failing; suite counts re-pinned (2339 unit, 304 callables, 223 handlers) in ci.yml + TEST_STRATEGY.md. MUTATION-TESTED both ways: neutralising the cap fails 4 tests, restoring it passes 11; making the job-scoped read answer by SUCCESS-only fails 1. Also re-pinned `EXPECTED_GATED_TOTAL` 44 -> 45 and added `readJobRefundStatus` to PINNED_PARTY_SCOPED and the refund-read classification, and narrowed the `check_payout_enablement` inline fixture to the new id format. NOT RUN: the Firestore emulator (the jar host is blocked in this sandbox) and any Android build (the Gradle distribution cannot be downloaded), so the emulator assertions and the three Android edits are CI-only evidence. `performEscrowRefund` is behind REFUNDS_ENABLED = false and no real money was or could be moved here. AC1 'cancelled/disputed job returns funds' stays unproven end-to-end for that reason; AC2 'duplicate refund blocked' is now proven at the policy level (same amount twice, and cumulative over-refund) and the concurrency claim is emulator-tested in CI.

2026-11-24 local hardening (REM-027): the previous pure policy converted malformed refund-history amounts to zero and treated a FAILED-only history as refundable, despite the server reservation requiring reconciliation. The summary now requires strictly positive safe integer amounts and safe totals; invalid rows/totals fail closed, and the decision rejects malformed summaries or any positive failed total until independent reconciliation. Before the implementation, the new regression set failed 4 cases; after it, the TypeScript build, targeted refund tests (13/13), full backend suite (2902/2902), build freshness and refund/money-movement guards pass. A Firestore-handler assertion for aggregate overflow/no-lock was added and syntax-checked only; Java is unavailable, so Firestore emulator and Android acceptance remain unrun, and provider acceptance was not attempted. REFUNDS_ENABLED remains false. No real money or deployment; story remains IN_PROGRESS.

2026-11-24 follow-up: extracted the post-provider outcome/status write boundary behind an injected Firestore writer while keeping the production gate and reservation in front of Axios. Deterministic stub coverage verifies malformed access tokens stop before the refund endpoint, token failure persists FAILED, uncertain HTTP/disconnect persists NEEDS_RECONCILIATION without a job transition, accepted 200/201/202 persists PENDING before the job transaction, and persistence errors propagate. Refund tests 14/14 and full Functions suite 2903/2903 pass locally; coverage, test-registration, suite-count, documentation and repository guards pass. Mock-only evidence; no provider call, deployment, money movement, or status promotion. Owner-authorized sandbox acceptance and the verified provider-specific status adapter remain outstanding; REFUNDS_ENABLED remains false.

2026-11-24 follow-up: collection-status responses are now a distinct non-settling type; only the `kind: ok` refund-specific adapter variant carries `REFUND_STATUS` provenance and its operation reference. The legacy collection query is explicitly mapped to `collection_status`, and terminal collection statuses require reconciliation. The exact refund/refundStatus tests pass 41/41; full Functions suite 2903/2903; coverage and guards pass. This is local type/policy hardening only. No verified refund-status adapter or provider acceptance is claimed; no provider call, deployment, money movement, or gate change occurred. REM-027 remains IN_PROGRESS.

2026-11-24 follow-up: failed refund-document persistence is tested before any job transition. After a stubbed accepted provider response, the writer error propagates and the job-state writer is not called. This extends mock-only failure-path evidence; no provider call, deployment, money movement, gate change, or status promotion occurred.

2026-11-24 status-policy follow-up: refund status queries that return provider_error, provider_timeout, not_found, or malformed evidence now require NEEDS_RECONCILIATION instead of silently leaving the refund apparently PENDING. This does not settle or infer a provider outcome. Functions build, focused refundStatus tests 27/27, full Functions suite 2903/2903, and repository guard (95 assertions) pass. No current provider contract or owner-authorized sandbox E2E is available; both refund gates remain false and REM-027 stays IN_PROGRESS.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
A refund is a provider request and it is now polled: `getRefundStatus` (callable) and hourly `reconcileRefunds` settle the record from the provider instead of leaving it PENDING for ever, and `decideRefundStatus` flags an amount disagreement for a human. A partial refund now reduces the escrow via `applyRefundToEscrow`: the remainder stays FUNDS_LOCKED_IN_ESCROW and payable, only a full refund closes it as REFUNDED, and an over-refund never drives the escrow negative. 8 refund-status tests. Not verified: MTN refund sandbox unavailable; the sweep has never run against real data. Local hardening (2026-11-24): collection-status responses are now a distinct non-settling type; terminal collection results require reconciliation, while only refund-specific evidence can reach settlement policy. Mocked tests and local suites pass, but the verified provider status contract and owner-authorized sandbox E2E remain outstanding; both refund gates stay false. Status-query failures (provider_error, provider_timeout, not_found, malformed) now require NEEDS_RECONCILIATION; they are not treated as pending evidence. Focused refundStatus tests 27/27 and full Functions suite 2903/2903 pass. Provider contract and owner-authorized sandbox E2E remain outstanding; both refund gates stay false.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-034` — Implement real SOS dispatch

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `CRITICAL`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-002` — `DONE` — Restore the backend build
- `REM-011` — `IN_PROGRESS` — Remove and rotate the committed SMS/OTP key

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
SmsNotificationService.kt
```

**Item 2**

```text
SkillsExchangeRepository.kt
```

**Item 3**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Alert received with provider ID
```

**Item 2**

```text
failure is reported to the user
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Real delivery to test handset; failure-path test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

```text
PENDING
```

- **evidence_required:**

```text
Delivery receipt and callable log
```

- **verification_note:**

```text
evidence: R15 re-execution. The FILED DEFECT IS FIXED — the stub that 'logs and returns SENT without sending' no longer exists (`grep dispatchEmergencySosAlert` finds nothing). What replaced it sends for real and reports what happened. The AC's named verification ('real delivery to a test handset') is a PHYSICAL-DEVICE test that cannot run in this environment; the failure-path half can, and is executed. REAL DELIVERY PATH. A SOS raise writes a `sosIncidents` document; the Firestore trigger `onSosIncidentCreated` (`functions/src/index.ts:2110`) throttles and de-duplicates FIRST (`:2113-2140`, 'every check below this line costs money and pages a human'), then `selectSosRecipients` + `buildSosMessage`, then loops `sendSmsAlert(phone, message)` counting `delivered` (`:2189-2198`). `sendSmsAlert` (`:2089`) loads Africa's Talking config, creates a real sender and returns `result.ok`; when unconfigured it LOGS and returns false rather than pretending (`:2091-2095`). NEVER FABRICATE SUCCESS. The outcome is written onto the incident as `dispatch.status = NO_RECIPIENTS | SENT | FAILED` with `recipients`/`delivered` counts (`:2200-2212`). The client re-reads it through `getSosDispatchStatus` (`:3492`) into `SosDispatchInfo` (`FirebaseService.kt:888-900`) and the UI consumes both the message and `adviseDirectCall` (`MainScreen.kt:791-792`). AC1 'Alert received with provider ID': attribution is real, not assumed — `raiserUid = assignedProviderUid || postedByUid` (`:2177`) with both branches unit-tested (`sosDispatch.test.mjs:54` provider-raised, `:60` owner-raised). Whether the SMS physically arrives is the device test that cannot be run here. AC2 'failure is reported to the user' — EXECUTED. `functions/test/sosStatus.test.mjs` (7 tests) pins every state: success names the count (`:20`), partial delivery says so and advises calling (`:31`), no-recipients is stated plainly (`:41`), and 'a failed dispatch never reads as success' (`:52`) asserts the message says 'could not be sent' and does NOT match /delivered|on the way|help is/i, with `adviseDirectCall === true`. Also covered: absent dispatch is PENDING while fresh and UNCONFIRMED when stale (`:60`), and an unreadable record degrades to UNKNOWN rather than optimistic (`:76`). Plus `sosDispatch.test.mjs` (6) on recipient selection, message content, and not inventing a missing location. DELIVERY-SENDER FAILURE PATHS ARE TESTED, and my first reading of this was too pessimistic. I initially recorded that the transport 'is not an injection seam, so the delivery leg cannot be driven' — that is WRONG about the sender. `createSmsSender(config, transport)` (`sms.ts:91`) takes the transport as a parameter, and `functions/test/sms.test.mjs` injects all three failure shapes: a provider that answers 200 with `InsufficientBalance` -> `ok === false` (`:57`), a transport that THROWS -> `ok === false` with the error preserved (`:60-62`), and empty recipients/message -> the provider is never called at all (`:70-75`). So 'never fabricate success' is proven at the unit that decides success. WHY STILL PENDING, now for ONE reason: PR #150 closed everything else. The trigger body is exported (`dispatchSosIncident`) and the transport is injectable (`setSmsTransportForTests`), so `functions/test/sosDispatchTrigger.emulator.mjs` runs the real body under the Firestore emulator in a dedicated CI job — 4 tests, pinned. It asserts: SENT with real counts; a throwing provider records FAILED with delivered 0 and never SENT; a 200 carrying `InsufficientBalance` is FAILED, not SENT; and no recipients records NO_RECIPIENTS instead of returning silently. The remaining item is the story's own verification line — 'real delivery to test handset' — which is a physical device and a live Africa's Talking round trip. It cannot be produced by any emulator, so it stays a manual release check.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
SOS incidents now trigger real dispatch: SMS to the user emergency contact and SOS_DISPATCH_NUMBERS through the Africa's Talking messaging API, with provider response parsing, masked logs, at-most-once attempt and a recorded SENT/FAILED/NO_RECIPIENTS outcome. 11 tests. Requires SMS credits and a handset to verify.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: REM-011 (IN_PROGRESS). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `REM-035` — Add server push and escalation

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `CRITICAL`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-034` — `VERIFICATION_PENDING` — Implement real SOS dispatch
- `REM-023` — `DONE` — Provision admin claims and gate the admin UI

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
NotificationRouting.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Push and fallback sent
```

**Item 2**

```text
unauthenticated raise still escalates or fails loudly
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
On-call device receives SOS; profile-missing path test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

```text
PENDING
```

- **evidence_required:**

```text
FCM delivery log and test transcript
```

- **verification_note:**

```text
evidence: R15 re-execution. The FILED DEFECT IS FIXED on both halves — 'no `admin.messaging` send exists' and 'SOS is silent when no profile resolves'. AC1 'Push and fallback sent': `onSosIncidentCreated` (`functions/src/index.ts:2110`) sends an SMS alert to every selected recipient, then pushes to the `sos_dispatch` topic via a real `admin.messaging().send` (`:2216`). Both legs are present — SMS is the fallback for a desk without the app, push is the fast path. `sendSmsAlert` returns `false` (never a fabricated success) when the provider is unconfigured, rejects, or throws (`:2089-2103`), and those three shapes are unit-tested end to end at the sender seam (`sms.test.mjs:57-75`: a 200 response carrying `InsufficientBalance`, a transport that throws, and empty recipients never calling the provider at all). AC2 'unauthenticated raise still escalates or fails loudly' — EXECUTED, and this is the half that needed work. The old silence was: no resolvable profile -> no emergency contact -> nothing sent and nothing said. Now `selectSosRecipients(configured, contact)` merges the PLATFORM numbers (`SOS_DISPATCH_NUMBERS`) with the personal contact and dedupes (`sosDispatch.ts:42-60`), so a missing profile does not empty the recipient list. I ran the function directly against the built output to confirm the AC's exact scenario rather than infer it: `selectSosRecipients('+256700111222,+256700333444', undefined)` -> `['+256700111222','+256700333444']` — it still escalates. And when NOTHING is configured, `selectSosRecipients(undefined, undefined)` -> `[]`, which the trigger records as `dispatch.status = "NO_RECIPIENTS"` (`:2190-2210`) instead of returning silently — the failure is loud and visible to the admin queue and to the raiser through `getSosDispatchStatus`. Attribution is also explicit rather than assumed: `raiserUid = assignedProviderUid || postedByUid`, with both branches tested (`sosDispatch.test.mjs:54,60`), and the code records `emergencyContactOnFile` so the console shows that the personal-contact leg did not run instead of implying it did. THAT SEAM IS NOW CLOSED (PR #150, merged). The note above used to say the emulator could not drive the trigger because it wired a module-level transport const. That is no longer true: the const is now `defaultSmsTransport` behind `setSmsTransportForTests()`, the trigger body is `exported dispatchSosIncident(snapshot)` with `onSosIncidentCreated` as a one-statement adapter, and `functions/test/sosDispatchTrigger.emulator.mjs` (4 tests, new CI job 'SOS dispatch trigger (emulator)') runs the REAL body against the Firestore emulator. It asserts the outcomes this story is about: a delivered alert records SENT with real counts; a throwing provider records FAILED with delivered 0 and never SENT; a 200-with-`InsufficientBalance` is FAILED, not SENT; and no recipients records NO_RECIPIENTS rather than returning silently, with the provider never called. That last case is the 'SOS is silent when no profile resolves' defect, executed rather than argued. WHY STILL PENDING, and it is now a single reason: the story's verification line is 'on-call device receives SOS'. That is a physical handset receiving a push and an SMS from live Firebase and Africa's Talking, and no emulator can produce it. Everything the repository can decide is decided and executed; what remains is one manual release check on a real device.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
The same trigger sends an FCM notification/data message to the sos_dispatch topic and records push failures without failing the incident. Needs a Firebase project and a registered device.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: REM-034 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-038` — Add SOS throttling, dedup and admin audit

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `MEDIUM`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-034` — `VERIFICATION_PENDING` — Implement real SOS dispatch
- `REM-023` — `DONE` — Provision admin claims and gate the admin UI

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
firestore.rules
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
admin UI
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Duplicate SOS suppressed
```

**Item 2**

```text
admin actions recorded immutably
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Abuse/dedup tests; audit-log inspection
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Rules test and audit sample
```

- **verification_note:**

```text
evidence: R15 re-execution. The filed premise — 'no rate limit, duplicate suppression or admin action log' — is FALSE on all three, and all three are executed. This story had no note at all. THROTTLE: `onSosIncidentCreated` calls `evaluateSosRate` BEFORE any delivery, deliberately — the code comments why ('every check below this line costs money and pages a human'). A refused raise records `dispatch.status = SUPPRESSED` with `suppressed: "THROTTLED"` on the incident rather than returning silently, so the raiser is not left believing help is coming. Counter state lives at `users/{uid}/sosRateLimits/sos` (`sosAbuse.ts:26`) and `firestore.rules` denies ALL client writes to it (`:535-539`), because a client that could write it could reset its own throttle. DEDUP: a second guard keys on `jobId` — not on the raiser — because the client's document id is `sos_<jobId>`, so a retry from another device lands on the same id. A duplicate records `SUPPRESSED / DUPLICATE`. I did not take these on trust: they fired in my own SOS trigger suite while I was debugging it, twice — once as THROTTLED and once as DUPLICATE — which is how I found that four tests sharing one `jobId` were being correctly refused. ADMIN AUDIT: `appendSosAudit` (`index.ts:3630-3670`) writes one line to `admin_audit` per administrator SOS action, written with `.create()` rather than `.set()` so an existing id cannot be OVERWRITTEN — an append-only guarantee at the API call, not just a convention. If the write collides the action still proceeds and the audit gap is logged loudly rather than swallowed. The rules make `admin_audit` admin-readable and `allow write: if false` (`:528-533`), so no client can forge or erase the trail. TESTS — EXECUTED: `functions/test/sosAbuse.test.mjs`, 20 tests, `# pass 20` in the 672-test backend suite. They pin, among others: the window accumulates and stops at the limit (`:25`); a REFUSED raise does not extend or refresh the window (`:38`); a backwards clock jump is a fresh window, not a permanent lockout (`:54`); a repeat raise on the same open job inside the window is suppressed (`:67`) while a different job never is (`:77`); a CLEARED incident does not suppress a new raise (`:81`); a missing `raisedAt` never suppresses a real alarm (`:93`); audit entries name action, incident, actor and both states (`:108`); audit ids sort in event order (`:129`); two admins acting on one incident get distinct ids (`:147`); an unauditable transition is refused (`:185`); and a double-acknowledge is refused so the second admin learns they were beaten to it (`:205`). STATUS: stays VERIFICATION_PENDING only because the story's verification line pairs 'abuse/dedup tests' with an 'audit-log inspection' on a live deployment. The tests half is done and executed; inspecting the real `admin_audit` collection requires a deployed project, which this environment does not have.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: REM-034 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-040` — Make admin escalation reachable

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `MEDIUM`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-023` — `DONE` — Provision admin claims and gate the admin UI
- `REM-035` — `VERIFICATION_PENDING` — Add server push and escalation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
MainScreen.kt
```

**Item 2**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Named on-call receives and acknowledges SOS
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Admin login receives SOS end-to-end
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
E2E escalation log
```

- **verification_note:**

```text
evidence: IMPLEMENTED in PR #154; stays VERIFICATION_PENDING on the same one thing as REM-034/035 — a live end-to-end with a real handset and a real operator account. THE FILED PREMISE WAS FALSE, both halves. 'No admin can hold the claim': false since REM-023 — `scripts/grant-admin.js` is an audited provisioning path that preserves other custom claims, revokes refresh tokens so the new claim takes effect, and writes an `admin_audit` record naming the actor; `buildAdminAuditRecord` refuses a missing actor, so the trail cannot be anonymous. 'The UI gate is client-side (`isAdminUnlocked = true`, MainScreen.kt:832)': false — `isAdminUnlocked` is now `viewModel.isAdminVerified`, fed by the `getAdminAccess` callable and failing closed on any exception. Verified by grep: zero hardcoded `isAdminUnlocked = true` remain. THE REAL GAP WAS DIFFERENT, and only visible by running the check rather than reading the finding: `acknowledgeSosIncident()`, `resolveSosIncident()`, `adminSosQueue` and `adminSosError` all existed in the ViewModel and had ZERO call sites, and no composable referenced an SOS incident at all — the code's own comment read 'backend foundation, no UI yet'. The server could page an operator, the operator could receive the page, and there was no screen on which they could act. An SOS nobody can acknowledge is the same outcome as one that was never dispatched. WHAT WAS BUILT: `AdminSosDeskSheet` (active incidents with job, district, masked raiser, raised/acknowledged times, and per-row Acknowledge/Resolve), a drawer entry that shows the active count so an emergency is visible without a second tap (badge turns red when live), and callback forms of acknowledge/resolve so the operator learns whether the call landed — a spinner followed by silence would leave them believing the raiser had been told. Wired through MainScreen; compiles in CI (all 10 checks green on #154). AUTHORIZATION IS UNCHANGED BY DESIGN and lives in the callables, not the UI: both actions still run `checkAdminCaller` and refuse anyone without the `admin` claim. The sheet only disables buttons until the SERVER-confirmed `isAdminVerified` is true. Deleting the sheet would not weaken authorization by one bit — it would only make an authorized operator unable to act. GUARDS: copy is resource-backed in both locales so the frozen inline-copy debt stays 607/607; a 9.5sp chip I first wrote was caught by the text-scale floor and raised to 10sp; audit counts updated to the tree (124 `stringResource` sites, 135 resources). WHY STILL PENDING: the criterion is 'named on-call receives and acknowledges SOS' with required evidence 'E2E escalation log'. Receiving requires a physical handset and a real FCM/SMS round trip (REM-034/035's same wall); acknowledging requires a provisioned admin and a deployed project. The screen that performs the acknowledge now exists and compiles; producing the log line needs a deployment this environment does not have. THE ONE THING I FLAGGED AS OWED IS NOW DONE (PR #155). I wrote here that the app never collects `emergencyContactPhone`, so the personal-contact leg of the runbook does not run. Following that up found a real BUG rather than a missing feature: the dispatch read `emergencyContactPhone`, which nothing has ever written, while the app has collected a backup contact all along since REG-003/004 — `ProfileSettingsSheet` writes `backupContactPhone`, the ViewModel persists it, `saveUserIdentityToServer` mirrors it to `users/{uid}.backupContactPhone`, and `ProfileValidators` refuses one equal to the primary number. So a user could save a contact who knows them and the incident would record `emergencyContactOnFile: false` about a field they had filled in — the message blamed the user for a server bug. The read now takes `backupContactPhone` first with `emergencyContactPhone` as a fallback, `sosStatus` names the real control again instead of claiming none exists, and a fifth emulator test asserts on the TRANSPORT that the saved number is actually dialled. Every earlier test in that file passed while this bug was live, because none of them ever saved a contact. Proven in both directions: with the old read `selectSosRecipients("", undefined)` is `[]` (NO_RECIPIENTS); with the fix it is `["+256700999888"]`. This also exposed that ci.yml pinned the SOS count by hand, so the suite is now registered in `check_suite_counts.mjs` and a count drift names the suite rather than the number. CORRECTED 2026-11-24 (REM-074). The paragraph above says both actions 'still run `checkAdminCaller` and refuse anyone without the `admin` claim'. The callables did. The app never called them: `acknowledgeSosIncident` and `resolveSosIncident` on the ViewModel were routed to `SkillsExchangeRepository.acknowledgeSos` / `resolveSosIncident`, which write the local Room row and return -- no `getHttpsCallable`, no `admin_audit` line, and the server copy of the incident stayed `ACTIVE` forever, so `getSosQueue` and `getSafetyMetrics` kept counting a handled emergency as open. The sheet's own doc comment described the callable path, which is exactly the kind of prose that certifies a gap instead of closing it. The ViewModel now calls the server FIRST and writes Room only after it accepts, and the new state is mirrored. See REM-074 for the lifecycle defect found in the same code while verifying it.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: REM-035 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-047` — Move money to integer minor units

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `HIGH`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `REM-046` — `DONE` — Export the Room schema and test migrations

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
Entities.kt
```

**Item 2**

```text
DAOs
```

**Item 3**

```text
repository
```

**Item 4**

```text
UI formatters
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
No Double money fields
```

**Item 2**

```text
totals exact
```

**Item 3**

```text
migration preserves values
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Migration test with monetary fixtures; arithmetic tests
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Migration test output
```

- **verification_note:**

```text
evidence: R15 re-execution, twice. FIRST PASS found criterion 1 false and said so; this pass re-confirmed every figure against today's tree, because a note that was right about a moving target is still a note about a repository that no longer exists. CRITERION 1 'No Double money fields' — STILL FALSE, and the numbers still hold exactly: `Entities.kt` declares 31 `var x: Double` fields, of which 16 are money-shaped (`budget`, `calloutFee`, `emergencyAddonAmount`, `grandTotal`, `hourlyRate`, `laborRate`, `laborTotal`, `materialAdvanceAmount`, `materialsCost`, `materialsSubtotal`, `platformFee`, `proposedRate`, `recurringNegotiatedRate`, `safetyFee`, `walletBalanceDisplay` x2). Four minor-unit INTEGER columns do exist alongside them (`totalQuoteMinor`, `resolutionAmountMinor`, `amountMinor` x2) — the migration is PARTIAL by design, not absent. `scripts/check_money_representation.mjs` does not prove the criterion and its own output says so: 'money-shaped columns are INTEGER or allowlisted REAL ... This heuristic does not prove money flow or retention.' It enforces 'every REAL money column is knowingly classified', which is a weaker and honest claim. Verified by running it: passes, schema v35. CRITERION 2 'totals exact' — HOLDS for this app, for a reason worth stating rather than letting the storage type stand in for it: UGX is a ZERO-DECIMAL currency and the app is UGX-only, so exactness needs every amount to be a whole shilling at the moment it becomes money. `CurrencyUtils.roundToWholeShillings` rounds half-up deliberately (not Kotlin's ties-to-even) so the client agrees with the Node side's `Math.round`; a one-shilling disagreement is rejected server-side as `amount_mismatch`, and `momoCollection` refuses `!Number.isInteger(amountUgx)`. The rounding boundary carries this criterion, and both ends of it are enforced. CRITERION 3 'migration preserves values' — STILL UNTESTED, and now precisely: I checked whether the conversion had landed since the last pass. `MIGRATION_27_28` (`AppDatabase.kt:586`) converts the WALLET tables to `amountMinor` using the invalid-value quarantine (`typeof`, 2^53 bound, round-trip `ROUND(amount*100)/100 = amount`), and is covered by `DatabaseMigrationChainTest`; but the 16 entity columns above have NO conversion migration at all, so there is no value-preservation property to test yet. Criterion 3 is owed because the thing it would test does not exist. CONCLUSION: the story is correctly open. What is owed is a real schema migration for the 16 legacy money columns, with a value-preservation test built the way `MIGRATION_27_28`'s was (quarantine unrepresentable values rather than silently rounding them).
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: R15 re-execution, twice. FIRST PASS found criterion 1 false and said so; this pass re-confirmed every figure against today's tree, because a note that was right about a moving target is still a note about a repository that no longer exists. CRITERION 1 'No Double money fields' — STILL FALSE, and the numbers still hold exactly: `Entities.kt` declares 31 `var x: Double` fields, of which 16 are money-shaped (`budget`, `calloutFee`, `emergencyAddonAmount`, `grandTotal`, `hourlyRate`, `laborRate`, `laborTotal`, `materialAdvanceAmount`, `materialsCost`, `materialsSubtotal`, `platformFee`, `proposedRate`, `recurringNegotiatedRate`, `safetyFee`, `walletBalanceDisplay` x2). Four minor-unit INTEGER columns do exist alongside them (`totalQuoteMinor`, `resolutionAmountMinor`, `amountMinor` x2) — the migration is PARTIAL by design, not absent. `scripts/check_money_representation.mjs` does not prove the criterion and its own output says so: 'money-shaped columns are INTEGER or allowlisted REAL ... This heuristic does not prove money flow or retention.' It enforces 'every REAL money column is knowingly classified', which is a weaker and honest claim. Verified by running it: passes, schema v35. CRITERION 2 'totals exact' — HOLDS for this app, for a reason worth stating rather than letting the storage type stand in for it: UGX is a ZERO-DECIMAL currency and the app is UGX-only, so exactness needs every amount to be a whole shilling at the moment it becomes money. `CurrencyUtils.roundToWholeShillings` rounds half-up deliberately (not Kotlin's ties-to-even) so the client agrees with the Node side's `Math.round`; a one-shilling disagreement is rejected server-side as `amount_mismatch`, and `momoCollection` refuses `!Number.isInteger(amountUgx)`. The rounding boundary carries this criterion, and both ends of it are enforced. CRITERION 3 'migration preserves values' — STILL UNTESTED, and now precisely: I checked whether the conversion had landed since the last pass. `MIGRATION_27_28` (`AppDatabase.kt:586`) converts the WALLET tables to `amountMinor` using the invalid-value quarantine (`typeof`, 2^53 bound, round-trip `ROUND(amount*100)/100 = amount`), and is covered by `DatabaseMigrationChainTest`; but the 16 entity columns above have NO conversion migration at all, so there is no value-preservation property to test yet. Criterion 3 is owed because the thing it would test does not exist. CONCLUSION: the story is correctly open. What is owed is a real schema migration for the 16 legacy money columns, with a value-preservation test built the way `MIGRATION_27_28`'s was (quarantine unrepresentable values rather than silently rounding them).
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 4 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-049` — Bound and index list reads

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
Daos.kt
```

**Item 2**

```text
repository
```

**Item 3**

```text
UI lists
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
No unbounded list query on hot paths
```

**Item 2**

```text
p95 within budget
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Query-plan check; load test with volume data
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

```text
PENDING
```

- **evidence_required:**

```text
Query plans and load report
```

- **verification_note:**

```text
IN PROGRESS: criterion 1 holds and is guarded; criterion 2 ('p95 within budget') is NOT measured and this repository has no instrument that could.

Criterion 1, no unbounded list query on hot paths: holds, and is now proven in both directions. check_query_limits reports 60 list queries all carrying LIMIT and 1 client snapshot listener bounded, and check_firestore_indexes confirms the 7 queries that need a composite index have one and that all 7 declared indexes are needed (a declared-but-unused index is a write cost with no read benefit).

The guard itself was the gap. It shipped WITHOUT a --selftest, so the counts it reports rested on code nobody had driven with a bad input: a guard that only ever sees a clean tree looks identical to one that cannot fail. It now exports unboundedQueries/unboundedListeners and has 7 cases -- a bounded query allowed, an unbounded one refused, COUNT(*) not mistaken for a list read, a listener with limit( allowed, one without refused, and a limit appearing 700 characters later (a different statement) NOT counted as bounding it. Wired into CI, self-tests 53 -> 54. Same 60/1 on the real tree, so the refactor changed no verdict.

Criterion 2 is why this is not DONE. A p95 needs telemetry from a running app against a real Firestore project; there is no load test, no benchmark harness and no performance budget recorded anywhere in the repo. Claiming it would be the same class of claim this re-verification keeps falsifying. What is true is narrower and worth stating: every read is bounded at the source, so the unbounded case that would blow the budget cannot occur.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
All 50 Room list queries now carry explicit LIMIT caps (providers 500, jobs/quotes/disputes 200, chat/audit 500, notifications 200, guarantors 20). scripts/check_query_limits.mjs passes. No query-plan or volume test was run.
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-053` — Add provider contract tests and a real Maps key

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-005` — `DONE` — Create a CI pipeline

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/build.gradle.kts
```

**Item 2**

```text
test suite
```

**Item 3**

```text
CI secrets
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Contracts verified
```

**Item 2**

```text
map renders with injected key
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Contract tests against sandbox; map render test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
CI log and screenshot
```

- **verification_note:**

```text
evidence: the Maps key is injected from the environment, and the provider contract is only partly tested. `app/build.gradle.kts:31-34`: MAPS_API_KEY is injected at build time via the Secrets Gradle Plugin from `.env`, with the placeholder `DEFAULT_MAPS_API_KEY` and an explicit 'never commit a real key' comment; `AndroidManifest.xml:90` documents the same. So there is no hardcoded key — which was the security half. The 'real Maps key' half is unverifiable from here by definition: a working key is a provisioned Google Cloud credential, and CI builds with the placeholder. Provider CONTRACT tests exist for the backend callables each provider integration depends on, but the third-party contract (does Maps actually render, does the SMS provider accept the payload) needs the live provider. IN_PROGRESS.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: the Maps key is injected from the environment, and the provider contract is only partly tested. `app/build.gradle.kts:31-34`: MAPS_API_KEY is injected at build time via the Secrets Gradle Plugin from `.env`, with the placeholder `DEFAULT_MAPS_API_KEY` and an explicit 'never commit a real key' comment; `AndroidManifest.xml:90` documents the same. So there is no hardcoded key — which was the security half. The 'real Maps key' half is unverifiable from here by definition: a working key is a provisioned Google Cloud credential, and CI builds with the placeholder. Provider CONTRACT tests exist for the backend callables each provider integration depends on, but the third-party contract (does Maps actually render, does the SMS provider accept the payload) needs the live provider. IN_PROGRESS.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If an external Maps/geocoding API is used: usage-based billing may apply; no paid key or service is assumed.
```

---

### `REM-056` — Fix typography and add localisation

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `REM-001` — `DONE` — Restore Android compilation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
ui/theme
```

**Item 2**

```text
ui/screens
```

**Item 3**

```text
res/values/strings.xml
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Minimum sizes met at 200%
```

**Item 2**

```text
zero hardcoded UI strings
```

**Item 3**

```text
locale works
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Font-scale test; lint HardcodedText; locale switch
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Screenshots and lint log
```

- **verification_note:**

```text
evidence: PARTIAL — one localisation exists, typography is not proven. Locales: `app/src/main/res/` contains `values` and `values-sw` (Swahili) — a real second locale, and `check_audit_numbers.mjs` passes with '124 stringResource sites, 135 string resources, 2 locales', so the strings are in resources rather than inlined. That is the structural precondition for localisation and it is measured. NOT done: the typography half of the story. There is no evidence of a type scale applied across screens — no theme-level scale verified, and the hardcoded inline sentences that the audit counted (607 across 8 spellings) are precisely the material the typography and localisation work has to absorb. IN_PROGRESS: a second locale with 135 resources does not mean the UI is localised, let alone that it sets type correctly.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
Localisation started rather than finished: 15 safety/money/onboarding strings now live in res/values/strings.xml with a drafted values-sw locale (no native-speaker review), and a Swahili render is asserted in CI. scripts/check_ui_copy.mjs holds the remaining 472 inline sentences as a baseline that may fall but not rise, so the debt is counted and frozen instead of estimated. Typography: the contrast and font-scale tests cover legibility; a 200% font-scale render is asserted. Not met: 'zero hardcoded UI strings'.
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-057` — Standardise money and error presentation

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-056` — `IN_PROGRESS` — Fix typography and add localisation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
ui/components
```

**Item 2**

```text
util formatters
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Amounts grouped and exact
```

**Item 2**

```text
no raw exceptions in UI
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Formatter unit tests; error-copy review
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Unit test output and screenshots
```

- **verification_note:**

```text
evidence: money formatting is centralised in `app/src/main/java/com/example/util/CurrencyUtils.kt`, so amounts are formatted by one implementation rather than by each screen. That is the 'standardise money presentation' criterion in the form that is verifiable without a device: one function, auditable, and a formatting bug is fixed once. Error presentation is the weaker half — error strings exist but the audit counted 607 inline sentences across 8 spellings, and error copy is part of that population, so errors are not yet standardised by the same argument. IN_PROGRESS. Claiming money presentation is DONE is fair; the story pairs it with errors, and errors are the larger, messier half.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
The error-presentation half is done where it was measurable: release failures and confirmations, field errors, an unreadable safety desk and the offline banner are polite live regions, and the palette now clears the WCAG AA floor for error text on its own surface (RedDanger 4.41:1 -> 5.24:1). Not verified: the claim about money truncation (toInt) and raw exception text needs a fresh audit against the current repository, which this round did not do.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `REM-058` — Add UI test hooks and screenshot tests

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-001` — `DONE` — Restore Android compilation
- `REM-005` — `DONE` — Create a CI pipeline

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
ui/screens
```

**Item 2**

```text
ui/components
```

**Item 3**

```text
app/src/test
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Critical controls selectable
```

**Item 2**

```text
visual diffs gated
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
UI tests in CI; screenshot baseline
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
CI log
```

- **verification_note:**

```text
evidence: NOT IMPLEMENTED, and this is the finding rather than a formality to record. `grep -rn 'testTag' --include=*.kt app/src` returns ZERO matches — there are no Compose test tags anywhere, so there are no UI test hooks to build screenshot tests on. `app/src/androidTest/java/com/example/` contains a single `ExampleInstrumentedTest.kt` (the Kotlin template default), and `app/src/test` holds the JVM suite. A screenshot test without test tags is a test that keys off visible text, which breaks on every copy change and on the second locale (REM-056) — which is why tags come first. None of that work has started. IN_PROGRESS is generous here; the accurate statement is that this story has no implementation.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
Test hooks exist where they were needed: 11 new Compose/semantics tests select controls by their accessible text or state, and ContrastTest needs no UI hook at all. Still missing: any screenshot baseline is still uncompared (Roborazzi is configured, no committed images), so 'visual diffs gated' is not met, and testTag usage was not introduced.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-059` — Add crash, ANR and performance telemetry

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-001` — `DONE` — Restore Android compilation
- `REM-007` — `IN_PROGRESS` — Restore release signing and hardening

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/build.gradle.kts
```

**Item 2**

```text
Application class
```

**Item 3**

```text
CI config
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Field crashes and ANRs visible within minutes
```

**Item 2**

```text
alerts configured
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Crash and ANR visible in dashboard; event schema review
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Dashboard link and event schema
```

- **verification_note:**

```text
evidence: NOT IMPLEMENTED — there is no telemetry sink at all. `grep -rn 'crashlytics' app/build.gradle.kts gradle/libs.versions.toml` returns NOTHING: the Crashlytics artifact is not a dependency, so the app does not report crashes or ANRs anywhere. There is no performance instrumentation either. Worth noting explicitly that REM-004 removed unused dependencies and Crashlytics was not removed — it was never there — so this gap is not a side effect of that prune. Stays IN_PROGRESS with no implementation. This is one of the two stories this sweep found entirely unimplemented (see REM-058), and it is the higher-severity one: an app that moves escrow money and does not report crashes is an app whose failures are invisible.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
R13 verified the finding: there is no Crashlytics, Performance Monitoring, analytics or alerting anywhere in the app or the functions. Nothing is wired, because the SDK needs a Firebase project registered by package name and signing fingerprint plus real devices, and this environment has neither - adding the dependency alone would compile and report nothing. What was delivered is the specification: docs/ops/RELIABILITY_AND_PERFORMANCE.md section 7 defines the SLIs (cold start p90, crash-free sessions, ANR rate, callable latency and error rate, escrow drift, offline-queue residue), proposed 28-day SLOs and the error-budget policy, so the remaining work is configuration rather than design. What is not done: no dashboard, no alert, and no crash or ANR has ever been observed for this app.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: REM-007 (IN_PROGRESS). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `REM-061` — Replace polling with push where possible

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-035` — `VERIFICATION_PENDING` — Add server push and escalation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
SkillsExchangeViewModel.kt
```

**Item 2**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Status arrives via push
```

**Item 2**

```text
polling bounded
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Latency and battery measurement
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Push log and measurement
```

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
The premise was exactly right: collection status was polled and no server-side FCM send existed. pollTrustedMoMoCollectionStatus slept and re-queried getMoMoCollectionStatus 8 times at 5-second intervals -- forty seconds -- and then stopped. If MTN took longer the money left the payer's wallet, the escrow locked server-side, and the app said nothing further; the person's next move was to open the app and guess. (1) PUSH: sendCollectionSettlementPush fires from BOTH settling paths -- the getMoMoCollectionStatus callable and the processMoMoWebhook callback -- because a push wired into one never arrives when the provider happens to call back first, and MTN calling back is the common case. It is one helper, it never throws (the payment already succeeded and the escrow is already locked; a delivery failure is a notification the person did not get, not a payment that did not happen), and it reuses sendUserPush so token cleanup is not reimplemented. (2) POLLING STAYS, BOUNDED: FCM is best-effort and notifications can be off, so the poll remains as the fallback and now stops the moment a push settles the same transaction. collectionPollBudget states the bound in one place and CLAMPS it -- a caller passing 10_000 attempts would turn a bounded poll into a background drain, which is the exact bug the criterion names. A test reads MOMO_STATUS_POLL_ATTEMPTS and MOMO_STATUS_POLL_INTERVAL_MS out of the Kotlin source and asserts both match, after my first draft claimed 15s while the client waits 5s. (3) THE COPY IS THE SAFETY PROPERTY. TIMEOUT does not say 'try again': MTN may still settle a timed-out collection and inviting a retry is how a payer gets charged twice, so the sentence says to check their MoMo messages first. NEEDS_RECONCILIATION produces NO push at all, because the platform does not know what happened and both 'confirmed' and 'failed' would be a guess dressed as a fact. (4) THE PAYLOAD IS SENDER-CONTROLLED. sanitiseCollectionStatus allowlists the four terminal states (lowercase is refused, not folded, so a payload cannot reach the screen by a route that skips the sanitiser), sanitiseTransactionRef refuses anything not reference-shaped, and CollectionSettlementBus -- a process-wide object in the same shape as the existing PushTokenRegistrar, because a FirebaseMessagingService cannot hold a ViewModel -- re-checks both before anything is stored. A push without a usable transactionRef is dropped entirely: it could only make the app reload everything. (5) MUTATION EVIDENCE, all run: 5/5 killed -- non-terminal states pushed, TIMEOUT inviting a retry, a push with no transactionRef sent anyway, the poll budget unclamped, and the deep link unencoded. (6) CI, and the one thing I got wrong: I merged #123 after android.yml went green on 3bc82b9, having reported that ci.yml had stopped triggering for this branch on pull_request events -- total_count 0 for every commit after 561c72f while android.yml fired for each. That observation was correct and the cause was GitHub-side, not a YAML defect: on the merge commit 989e2d4, ci.yml ran on push and ALL TEN checks passed, including the rules emulator at the pinned 97 and the backend units at the pinned 652. So the guard suite is verified, just not through the trigger I expected. (7) REMAINING, stated plainly: nothing is deployed, so no push has ever been delivered through FCM, and the latency and battery half of the verification criterion is UNMEASURED. I can show the poll now stops early and that the budget is bounded, and I cannot show a number for battery.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: REM-035 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `REM-063` — Add retries, circuit breaking and SLOs

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `REM-059` — `IN_PROGRESS` — Add crash, ANR and performance telemetry

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
SkillsExchangeViewModel.kt
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
ops runbook
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Outage degrades gracefully
```

**Item 2**

```text
SLO alert fires
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Failure-injection tests; alert firing
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Test log and alert config
```

- **verification_note:**

```text
evidence: PARTIAL — retries exist, circuit breaking and SLOs do not. Retries: `functions/src/providerRetry.ts` exists with tests, so calls to fragile third-party providers are retried under a policy rather than by hope. Circuit breaking: no breaker implementation — no module, no state machine for open/half-open. SLOs: not defined anywhere in the repo; no objective, no error budget, no measurement. IN_PROGRESS. Of the three nouns in the title, one is built, and the two that would make the system observable under failure are not — which is consistent with REM-059 finding no telemetry sink at all. A retry policy without a breaker and without an SLO is a mitigation with nothing watching it.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
R13 split the finding. Retries: functions/src/providerRetry.ts retries idempotent provider reads (transport errors, timeouts, 429, 5xx) with exponential jittered backoff capped at 3 attempts, and never retries a write - collection, payout, refund and SMS carry a provider reference and a blind repeat would risk a second transaction; applied to the MoMo status query with 7 tests. Timeouts and memory: functions/src/runtime.ts declares a 60 s/256 MB default and a 120 s/512 MB provider preset, enforced for every callable by a test, which also makes the retry budget fit (3 x 15 s plus backoff inside 120 s). What is not done: no circuit breaker (it needs shared state and an operator policy that a deployment would have to define), no dead-letter queue beyond the client's FAILED rows, no SLO alerting - the SLOs are specified in docs/ops/RELIABILITY_AND_PERFORMANCE.md section 7 and section 4 records why the breaker was deliberately left out.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: REM-059 (IN_PROGRESS). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `REM-065` — Add coverage and critical-path E2E

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `REM-064` — `DONE` — Make the Android test suite executable

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/build.gradle.kts
```

**Item 2**

```text
app/src/androidTest
```

**Item 3**

```text
CI
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Coverage measured
```

**Item 2**

```text
critical journeys pass end-to-end
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Coverage report; E2E suite
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Coverage and E2E reports
```

- **verification_note:**

```text
COVERAGE FIGURES RE-VERIFIED AND PUT UNDER A CHECK 2026-11-24; THE E2E HALF IS STILL ABSENT. AC1 (coverage measured) is real: the pure-core gate is 97.31 % line / 89.96 % branch / 96.90 % function over 2035 tests and 108 modules, whole-codebase 75.65 %, callable-suite index.js 44.34 %, all reproduced by running the suites. WHAT WAS WRONG: the paragraph in `docs/qa/TEST_STRATEGY.md` gap 2 that describes those numbers had EVERY figure stale -- 33.19 % for index.js (measures 44.34), 74.03 % whole-codebase (75.65), 97.66 % pure-core (97.31), 98 handler tests (224), 85 callable tests (304), 55 `onCall` exports (118) -- in a paragraph whose own parenthetical claims the figures were 'measured'. `report_coverage_transparency --check-docs` only understood the sentence shape `N of M compiled lines (P %)`, so everything else in that paragraph was unchecked prose; `scripts/report_coverage_transparency.mjs` itself also printed two stale literals ('pinned at 19 tests' and '89 handler + 5 SOS tests') next to freshly measured ones, and the first DUPLICATED a measured line two rows below it. Both now DERIVE from the same globs `check_suite_counts` counts (224 handler + 6 SOS), and a new `auditScopeClaims` makes --check-docs refuse the gap-2 paragraph when any figure disagrees, when only some are stated, or when the claim is deleted. Scoping note: the same numbers appear as HISTORY in `COVERAGE_ARCHITECTURE_REPORT.md` ('all 19 callable tests ran twice: # tests 719'), which was true of that commit; rewriting it to today's tree would destroy the record, so the check applies only to the document that presents them as current. A SECOND, WORSE INSTANCE FOUND: the gate list at the top of §2 said 'the 209 handler tests ... asserts `# pass 142`' and '149 emulator tests (139 executed, 10 gated)' while ci.yml pinned 224 and 203/190 -- and it said so in the same paragraph claiming 'the guard now reads the pins from `ci.yml`, which is why this paragraph and the workflow cannot drift again'. That claim was FALSE: check_suite_counts read the table rows but never this list. The list is now checked against the pins with the same `findPin` the workflow guard uses, and the paragraph says what is now true rather than what was hoped. I verified 190/203 independently (185 firestore + 5 denial-assert executed, 13 storage skipped) rather than copying the pin. Mutation-tested: restoring 209 fails, quoting the pin as 142 fails, restoring the correct values passes. AC2 (critical journeys pass end-to-end) REMAINS UNMET AND I DID NOT FAKE IT: `app/src/androidTest` holds exactly ONE file, the Android Studio template `ExampleInstrumentedTest` asserting `packageName == "com.example"`; nothing runs it in CI (no `connectedAndroidTest` anywhere in the workflows), so there is no instrumented run and no journey test. `docs/qa/TEST_STRATEGY.md` §7 gap 1 already says this plainly ('UNVERIFIED'). The Compose journeys (7 tests, 3 files) are JVM/Robolectric tests of screens, not an end-to-end run against a live backend. Backend 2339/2339, guards 251/251.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
R11 added the coverage half on both sides: backend thresholds (lines 90 / branches 80 / functions 90) against a measured 96.38/85.94/96.81, and JaCoCo for the client with jacocoTestReport, jacocoTestCoverageVerification (20 % line floor) and per-run reporting in the Android CI job. Critical journeys are covered at the ViewModel/Compose level (7 Compose tests) and the safety/money callables at the emulator level (19 handler tests), but no instrumented end-to-end journey runs on a device: app/src/androidTest still holds the template only.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 2 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `SAFETY-001` — Versioned, rule-based commission policy that refuses rather than clamps

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/commission.ts
```

**Item 2**

```text
functions/test/commission.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/commission.test.mjs 20/20 in node --test at this commit; the suite refuses a fee policy whose bands overlap, leave a gap, are unordered or exceed 10000 bps instead of clamping a bad rate, and a 10% policy reproduces the legacy hardcoded behaviour exactly. The commission rate was hardcoded 0.1 in the fee path before this module; the callables still call the old constant, which is the remaining wiring and is stated in the gap matrix.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/commission.test.mjs 20/20 in node --test at this commit; the suite refuses a fee policy whose bands overlap, leave a gap, are unordered or exceed 10000 bps instead of clamping a bad rate, and a 10% policy reproduces the legacy hardcoded behaviour exactly. The commission rate was hardcoded 0.1 in the fee path before this module; the callables still call the old constant, which is the remaining wiring and is stated in the gap matrix.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `SAFETY-002` — Least-privilege administrative role matrix and purpose-gated sensitive-record access

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/adminRoles.ts
```

**Item 2**

```text
functions/test/adminRoles.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/adminRoles.test.mjs 21/21 at this commit: 7 roles against 21 capabilities, an unknown role name grants nothing, a revoked actor keeps nothing, self-access to one's own record is refused, and evidence access requires a purpose reference. Before this module the backend had one flat isAdmin() check; nothing yet reads this matrix from a callable, which the gap matrix records as unwired rather than done.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/adminRoles.test.mjs 21/21 at this commit: 7 roles against 21 capabilities, an unknown role name grants nothing, a revoked actor keeps nothing, self-access to one's own record is refused, and evidence access requires a purpose reference. Before this module the backend had one flat isAdmin() check; nothing yet reads this matrix from a callable, which the gap matrix records as unwired rather than done.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `SAFETY-003` — Graduated enforcement with appeals and no record deletion

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/enforcement.ts
```

**Item 2**

```text
functions/test/enforcement.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/enforcement.test.mjs 26/26 at this commit: WARNING/RESTRICTION/SUSPENSION/TERMINATION, a timed restriction that lifts itself at expiry, TERMINATION refused without an evidence reference and with an expiry, appeals inside a window with self-review banned and UPHELD/OVERTURNED/REDUCED outcomes. Suspension deliberately keeps sign_in so the account can still appeal; an overturned appeal keeps the original decision on record.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/enforcement.test.mjs 26/26 at this commit: WARNING/RESTRICTION/SUSPENSION/TERMINATION, a timed restriction that lifts itself at expiry, TERMINATION refused without an evidence reference and with an expiry, appeals inside a window with self-review banned and UPHELD/OVERTURNED/REDUCED outcomes. Suspension deliberately keeps sign_in so the account can still appeal; an overturned appeal keeps the original decision on record.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `SAFETY-004` — Consent ledger with content-addressed legal documents and withdrawal

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/consentLedger.ts
```

**Item 2**

```text
functions/test/consentLedger.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/consentLedger.test.mjs 19/19 at this commit: required versus optional purposes, acceptance bound to a document content hash so accepting an older version is stale, withdrawal recorded as an event, and an optional marketing purpose that can never block service.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/consentLedger.test.mjs 19/19 at this commit: required versus optional purposes, acceptance bound to a document content hash so accepting an older version is stale, withdrawal recorded as an event, and an optional marketing purpose that can never block service.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `SAFETY-005` — Versioned job agreement with immutable originals and refused stale amendments

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/jobAgreement.ts
```

**Item 2**

```text
functions/test/jobAgreement.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/jobAgreement.test.mjs 21/21 at this commit: a 16-term agreement addressed by SHA-256 content hash, amendments applied as a new version that never overwrites the original, an amendment against a superseded version refused, and acceptance requiring both parties.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/jobAgreement.test.mjs 21/21 at this commit: a 16-term agreement addressed by SHA-256 content hash, amendments applied as a new version that never overwrites the original, an amendment against a superseded version refused, and acceptance requiring both parties.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `SAFETY-006` — Location privacy: exact GPS is default-deny and the public card is an allow-list

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/locationPrivacy.ts
```

**Item 2**

```text
functions/test/locationPrivacy.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/locationPrivacy.test.mjs 26/26 at this commit: maySeeExactLocation denies by default and opens only inside an assigned job, publicProviderCard is an allow-list that cannot emit address/NIN/phone/coordinates, and an approximate or stale distance returns UNKNOWN rather than denying a provider on a guess.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/locationPrivacy.test.mjs 26/26 at this commit: maySeeExactLocation denies by default and opens only inside an assigned job, publicProviderCard is an allow-list that cannot emit address/NIN/phone/coordinates, and an approximate or stale distance returns UNKNOWN rather than denying a provider on a guess.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If an external Maps/geocoding API is used: usage-based billing may apply; no paid key or service is assumed.
```

---

### `SAFETY-007` — Dispute lifecycle that freezes settlement and separates the decider from the appeal

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/disputeWorkflow.ts
```

**Item 2**

```text
functions/test/disputeWorkflow.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/disputeWorkflow.test.mjs 31/31 at this commit: 7 statuses, a deadline clock that marks an overdue dispute, evidence accepted only under a size and hash cap, a decision refused without an assigned administrator, a reason and evidence, an appeal that must go to a different decider, and settlementPermitted false while any dispute is open or under appeal. The suite caught a real defect in the first draft: withdraw() only refused RESOLVED, so a DECIDED dispute could be withdrawn to erase an adverse outcome.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/disputeWorkflow.test.mjs 31/31 at this commit: 7 statuses, a deadline clock that marks an overdue dispute, evidence accepted only under a size and hash cap, a decision refused without an assigned administrator, a reason and evidence, an appeal that must go to a different decider, and settlementPermitted false while any dispute is open or under appeal. The suite caught a real defect in the first draft: withdraw() only refused RESOLVED, so a DECIDED dispute could be withdrawn to erase an adverse outcome.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `SAFETY-008` — Cancellation policy for the seven brief cases with no invented penalty percentage

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/cancellation.ts
```

**Item 2**

```text
functions/test/cancellation.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/cancellation.test.mjs 22/22 at this commit: cases A-G each produce a balanced split where refund + provider + platform === collected, a duplicate payment refunds only the duplicate and forces review, and every rate comes from a policy that must be approvedForProduction. The module contains no forfeiture percentage, which is what brief section 12 forbids; a fee only applies once a business decision configures it.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/cancellation.test.mjs 22/22 at this commit: cases A-G each produce a balanced split where refund + provider + platform === collected, a duplicate payment refunds only the duplicate and forces review, and every rate comes from a policy that must be approvedForProduction. The module contains no forfeiture percentage, which is what brief section 12 forbids; a fee only applies once a business decision configures it.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `SAFETY-010` — Review moderation that repairs the reputation aggregate and refuses conflict-of-interest moderation

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/reviewModeration.ts
```

**Item 2**

```text
functions/test/reviewModeration.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/reviewModeration.test.mjs 19/19 at this commit: a factual accusation requires evidence before a review can be hidden, the review's author and its subject are both refused as moderators, and recomputeAggregate decodes only visible reviews through ratingsCore.applyRating, so hiding an abusive review actually repairs the average it had been dragging down - the defect a visibility flag alone would leave behind.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/reviewModeration.test.mjs 19/19 at this commit: a factual accusation requires evidence before a review can be hidden, the review's author and its subject are both refused as moderators, and recomputeAggregate decodes only visible reviews through ratingsCore.applyRating, so hiding an abusive review actually repairs the average it had been dragging down - the defect a visibility flag alone would leave behind.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `SAFETY-011` — Tamper-evident audit trail for reading another person's private data

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/sensitiveAccess.ts
```

**Item 2**

```text
functions/test/sensitiveAccess.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/sensitiveAccess.test.mjs 19/19, plus functions/test/sensitiveReadWiring.test.mjs 5/5. Entries are SHA-256 hash-chained, so an edit or a deletion in the middle is located by verifyChain -- asserted by tampering with a middle entry and watching verification break. THE WIRING GAP IS NOW PARTLY CLOSED: getDisputesQueue was returning every dispute -- both parties' statements, evidence references, payment records -- to any administrator with no purpose recorded and no trail, while every admin MUTATION wrote admin_audit and check_admin_audit_written.mjs exempted read-only callables. It now requires a purpose reference, records a NO_PURPOSE refusal as well as a grant, and appends through appendAudit to a per-actor-day chain in sensitive_access_ledger (admin-read, client-unwritable, with a line in the rules emulator suite). STILL OPEN, and it is the larger half: (1) only ONE callable is wired -- KYC document reads, private-message reads and payment-record reads are still unaudited; (2) per-role capabilities are NOT enforced on this path, because the live admin gate is the single `admin` claim and adminRoles needs a role model that does not exist on the callable side -- the comment in the helper says so rather than implying otherwise; (3) the chain is verified by tests, never by a scheduled job, so nothing would notice a break in production; (4) the audit write is best-effort and logs AUDIT_WRITE_FAILED rather than failing the read.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/sensitiveAccess.test.mjs 19/19, plus functions/test/sensitiveReadWiring.test.mjs 5/5. Entries are SHA-256 hash-chained, so an edit or a deletion in the middle is located by verifyChain -- asserted by tampering with a middle entry and watching verification break. THE WIRING GAP IS NOW PARTLY CLOSED: getDisputesQueue was returning every dispute -- both parties' statements, evidence references, payment records -- to any administrator with no purpose recorded and no trail, while every admin MUTATION wrote admin_audit and check_admin_audit_written.mjs exempted read-only callables. It now requires a purpose reference, records a NO_PURPOSE refusal as well as a grant, and appends through appendAudit to a per-actor-day chain in sensitive_access_ledger (admin-read, client-unwritable, with a line in the rules emulator suite). STILL OPEN, and it is the larger half: (1) only ONE callable is wired -- KYC document reads, private-message reads and payment-record reads are still unaudited; (2) per-role capabilities are NOT enforced on this path, because the live admin gate is the single `admin` claim and adminRoles needs a role model that does not exist on the callable side -- the comment in the helper says so rather than implying otherwise; (3) the chain is verified by tests, never by a scheduled job, so nothing would notice a break in production; (4) the audit write is best-effort and logs AUDIT_WRITE_FAILED rather than failing the read.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `SAFETY-012` — Retention by category with legal holds that outrank every expiry

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/dataRights.ts
```

**Item 2**

```text
functions/test/dataRights.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The policy is expressed as a pure function with no ambient state
```

**Item 2**

```text
Every branch is covered by node:test cases that pass in this environment
```

**Item 3**

```text
No percentage, fee or statutory period is invented where a business or legal decision is required
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
node --test functions/test/<module>.test.mjs
```

**Item 2**

```text
npm --prefix functions run build
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: executed, not inspected. functions/test/dataRights.test.mjs 18/18 at this commit: 12 data categories each with a purpose, access model and expiry action, a legal hold checked before the clock so an open dispute cannot lose its evidence to a nightly job, holds scoped to one subject and one category, and a deletion plan that reports per category what is deleted, anonymised or retained. The statutory day counts are placeholders awaiting a Ugandan legal review and are labelled as such in the module.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: executed, not inspected. functions/test/dataRights.test.mjs 18/18 at this commit: 12 data categories each with a purpose, access model and expiry action, a legal hold checked before the clock so an open dispute cannot lose its evidence to a nightly job, holds scoped to one subject and one category, and a deletion plan that reports per category what is deleted, anonymised or retained. The statutory day counts are placeholders awaiting a Ugandan legal review and are labelled as such in the module.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `INT-001` — Bring posted jobs into the dispatch status vocabulary

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A job created by the app is visible to sweepDispatchWindows (either it reaches POSTED, or the runner accepts REQUESTED) and the choice is documented
```

**Item 2**

```text
A job in a terminal status is never dispatched
```

**Item 3**

```text
firestore.rules still authorises the app's create path unchanged
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository implementation, documentation and local pure-Node regression tests can begin without an external decision. Any required real Firestore/emulator evidence remains unrun and must stay explicit; do not deploy or activate dispatch.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-002` — Write the dispatchEnabled opt-in

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `INT-001` — `NOT_STARTED` — Bring posted jobs into the dispatch status vocabulary

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A job created from the app has dispatchEnabled === true, set server-side or by an explicit user action
```

**Item 2**

```text
Existing jobs with the field absent are not retroactively dispatched
```

**Item 3**

```text
A test asserts pre-existing rows are untouched
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-001 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-003` — Decide the dispatch centre when a job has no coordinates

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `INT-001` — `NOT_STARTED` — Bring posted jobs into the dispatch status vocabulary
- `INT-002` — `NOT_STARTED` — Write the dispatchEnabled opt-in

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Posting either requires a location or the sweep skips the job with a visible reason
```

**Item 2**

```text
sweepDispatchWindows reports the skipped count
```

**Item 3**

```text
Business decision recorded in DECISIONS.md
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-001 (NOT_STARTED), INT-002 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: INT-001 (NOT_STARTED), INT-002 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-004` — Prove matching end to end on the emulator

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `INT-001` — `NOT_STARTED` — Bring posted jobs into the dispatch status vocabulary
- `INT-002` — `NOT_STARTED` — Write the dispatchEnabled opt-in
- `INT-003` — `NOT_STARTED` — Decide the dispatch centre when a job has no coordinates

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
An electrician job plus a plumber and an electrician worker, one sweep tick
```

**Item 2**

```text
Only the electrician receives an opportunity
```

**Item 3**

```text
The plumber's uid appears in no dispatch_attempts document
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-001 (NOT_STARTED), INT-002 (NOT_STARTED), INT-003 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-005` — Stamp a pricing policy version on every job

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
New jobs record pricingPolicyVersion
```

**Item 2**

```text
Historical jobs keep null and no fee changes
```

**Item 3**

```text
A test asserts an unpriced legacy job still validates
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository implementation and local pure-Node regression tests can begin without an external decision. Any required real Firestore/emulator evidence remains unrun and must stay explicit; do not deploy or change fees.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-006` — Replace the hardcoded 10 percent with resolveFeePolicy

- **Status:** `IN_PROGRESS`
- **Priority:** `P1`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `INT-005` — `NOT_STARTED` — Stamp a pricing policy version on every job

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A job priced under an old policy still validates after a new policy is published
```

**Item 2**

```text
momoCollection still rejects a tampered stored fee
```

**Item 3**

```text
A test proves a legacy job's effective rate is its original rate, not the current one
```

**Item 4**

```text
BLOCKED on the Bank of Uganda and MTN answers before it may charge a fee
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: THE LIVE PATH HAS ONE AUTHORITATIVE CALCULATOR AND THE CLIENT IS NOW PROVEN TO AGREE WITH IT; the story stays open because the CONFIGURABLE policy is still not what production uses. Trace at this commit: `platformFee.ts` holds the single arithmetic, `platformFeeFromBps` (exact half-up over basis points, integer-only, refusing non-integer/negative/out-of-range rates rather than clamping) and `legacyPlatformFee` which pins LEGACY_PLATFORM_FEE_BPS = 1_000 (10%). Every live money path calls one of those: `pricing.ts` (4 call sites), `feeLedger.ts` (2), `momoCollection.ts` (2), `cancellation.ts` (2) -- so the four hand-written copies are genuinely gone and `check_platform_fee_single_source.mjs` enforces that. WHAT WAS STILL UNGUARDED, AND IS NOW FIXED: that guard never reads a `.kt` file, so `app/.../util/JobMoney.kt` -- the copy that decides what a CUSTOMER IS SHOWN and whether they can afford it -- was the one implementation nothing compared against the server. I verified the defect was reachable, not theoretical: changing `laborTotal / 10 + if (laborTotal % 10 >= 5) 1 else 0` to `> 5` in the Kotlin left every existing money guard green. The new `scripts/check_client_server_fee_parity.mjs` extracts the Kotlin expression, translates it, and EXECUTES it against the real compiled `legacyPlatformFee` over 73 amounts -- every remainder 0..9 at seven magnitudes, plus 0, 1, 999999999 and 1e9. Mutation-verified in three directions: dropping the rounding entirely is refused as an unrecognised shape (a money rule that has been rewritten must be reviewed by a human, not approximated), `> 5` fails the COMPARISON and names the amount ('client and server disagree at 5 UGX: client=0, server=1'), and a 5% divisor fails on the rate. A client/server disagreement is the worst kind of money bug because the server is the charge and the client is the promise, and no test goes red when they differ by a shilling. STILL OPEN, and honestly: (1) `commission.ts` -- the versioned, rule-based `resolveFeePolicy` with MIN/MAX bps, effective-dating and `policyUsableInProduction` -- is imported by NOTHING (verified by a whole-tree import graph; it is one of five modules with no importer at all, alongside consentLedger, reconciliation, restoreValidation and workerDeductedQuote). So a fee-rate change is still a code change and a redeploy, not a configuration change, and there is no effective-dated policy collection. (2) The MODEL is still the owner's open decision: `legacy-customer-surcharge-v1` (customer pays labour + materials + fee on top, which is what every live path and the Kotlin mirror implement) versus `worker-deducted-v1` (`workerDeductedQuote.ts`, also imported by nothing, where the fee comes out of the worker's labour). Until that decision is made, wiring `commission.ts` would be wiring a policy nobody has chosen. (3) There is no `platformFeeBps`/`feePolicyVersion` stamp on job documents themselves, so a historical job cannot state which policy priced it -- the ledger entry does carry the policy, which is the record that matters for settlement, but the job document does not. (4) The Kotlin could not be compiled in this environment (no Android SDK), so the client figure is verified as ARITHMETIC against the server, not as a rendered screen. [RE-VERIFIED 2026-11-24, after GAP-026] AC1/AC2/AC3 RE-CHECKED BY EXECUTION, not by reading the note above: `validateStoredQuote` on a job stamped at 1000 bps whose fee is 10% returns ok; the SAME numbers re-stamped at 500 bps return `Platform fee mismatch: expected 5000, stored 10000`; a quote computed at 500 bps validates at 500 and not at the 10% constant. `functions/test/pricing.test.mjs` already proves the legacy-rate property directly ('a quote stamped at a rate the constant no longer agrees with still validates', 'the stamped rate wins over the current constant, not merely tolerated'), and that test's own comment records that its first version stamped 1000 bps -- the constant itself -- and therefore passed against the broken implementation; it was fixed to diverge. AC2 is proven at the money path by 'REM-029: a job whose stored fee or total was tampered with is refused' (`momoCollection.test.mjs`, 34/34 passing). Item (3) above is now also closed: GAP-026 shipped `platformFeePolicyVersion`/`platformFeeBps` as SERVER-OWNED fields on the quote, validated by `decideFeeStamp` and by a Firestore rules rule, so a job document can now state the policy that priced it. WHAT REMAINS IS ONE DECISION AND NOTHING ELSE: `scripts/check_orphaned_exports.mjs` records `commission.ts` in KNOWN_UNWIRED_MODULES with the stated reason 'writing it into the live path means deciding the rate schedule', and `check_policy_modules_are_reachable.mjs` keeps that visible and pinned. Wiring it would choose GAP-026's open customer-surcharge-vs-worker-deducted model (D-2026-11-19-3) and a rate -- a pricing/legal decision, not engineering. Stays IN_PROGRESS for that reason only; no code work on AC1-AC3 remains.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-005 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `INT-007` — Create and accept a versioned job agreement

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `INT-001` — `NOT_STARTED` — Bring posted jobs into the dispatch status vocabulary

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
An agreement is created on provider selection with a SHA-256 content hash
```

**Item 2**

```text
A provider cannot start work without both acceptances
```

**Item 3**

```text
An amendment creates a new version and the original hash is unchanged
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-001 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: INT-001 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-009` — Apply the cancellation policy through the existing refund path

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `INT-008` — `DONE` — Migrate dispute fields additively without stranding live rows

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A cancellation produces a split where refund plus provider plus platform equals collected
```

**Item 2**

```text
Money moves only through refundEscrow
```

**Item 3**

```text
With the policy unapproved no fee is charged and the UI says so
```

**Item 4**

```text
BLOCKED on legal review of the fee terms
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `INT-010` — Extend the existing consent documents instead of adding a second store

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
consents documents gain contentHash and an explicit purpose list
```

**Item 2**

```text
exportMyData still reports every consent
```

**Item 3**

```text
No second consent collection exists
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `INT-011` — Teach the retention sweep about legal holds

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
An open dispute creates a hold that blocks expiry for its categories
```

**Item 2**

```text
The scheduled applyRetentionPolicy skips held records
```

**Item 3**

```text
A test proves a held record survives an expired period
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `INT-012` — Implement the data correction right

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A user can correct profile fields through a callable
```

**Item 2**

```text
Every correction is audited
```

**Item 3**

```text
Identity documents are not self-editable
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-013` — Create enforcement records that gate user capabilities

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
users/{uid}/enforcement is the single source of restriction
```

**Item 2**

```text
Capability checks consult isRestrictedAt
```

**Item 3**

```text
A suspension keeps sign_in so the user can appeal
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-014` — Merge incident reporting into the existing reports path

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `INT-013` — `NOT_STARTED` — Create enforcement records that gate user capabilities

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
One incident store exists, not two
```

**Item 2**

```text
A CRITICAL report freezes accept_job before a human triages it
```

**Item 3**

```text
The reported party cannot see the reporter
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-013 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `INT-015` — Replace the admin claim boolean with a role-based operator authorization

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Every one of the 16 gated callables authorizes through authorize(actor, capability)
```

**Item 2**

```text
The admin claim remains authentication only
```

**Item 3**

```text
A KYC reviewer cannot decide a dispute or refund money
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
COVERED BY GAP-006 (P0), which is the authoritative story for this work and carries a superset of these acceptance criteria. This row is kept deliberately: deleting it would lose its history and break the INT area count in docs/traceability.md. Status stays NOT_STARTED because the work itself is not done — the link records where it will be tracked, not that it has been completed.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `INT-016` — Audit every read and write of sensitive records

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `INT-015` — `NOT_STARTED` — Replace the admin claim boolean with a role-based operator authorization

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The 4 read-only admin callables that read KYC, evidence and SOS location are classified and audited
```

**Item 2**

```text
The 5 mutating callables the guard does not classify (refundEscrow, resolveReport, reviewGuarantorSubmission, openReconciliationCase, recordReconciliationEvidenceFingerprint) are classified and write admin_audit
```

**Item 3**

```text
A scheduled verifyChain job alerts on a broken chain
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
npm --prefix functions run build
```

**Item 2**

```text
node --test functions/test/*.test.mjs
```

**Item 3**

```text
emulator suite where the story touches rules or persistence
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: INT-015 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-001` — Deploy rules, indexes and functions to a real Firebase project

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `GAP-021` — `NOT_STARTED` — MTN MoMo sandbox verification

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
.firebaserc
```

**Item 2**

```text
.github/workflows/deploy.yml
```

**Item 3**

```text
firebase.json
```

**Item 4**

```text
app/build.gradle.kts
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A staging Firebase project exists and is a SEPARATE project from skills-exchange-f9189
```

**Item 2**

```text
The deploy workflow can target staging without editing source, and cannot target production by accident
```

**Item 3**

```text
Android has a staging build flavour with its own google-services.json and App Check registration
```

**Item 4**

```text
Firestore rules, indexes, Storage rules and Functions all deploy to staging successfully
```

**Item 5**

```text
No secret value is committed to the repository at any point
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Re-verified 2026-11-24: .firebaserc still has only default=skills-exchange-f9189 (no staging alias); deploy.yml:180,183 still reads projects.default; 122 deploy runs, all 'Deploy: skipped'. Evidence: docs/TOP_10_GAPS_IMPLEMENTATION_STATUS.md GAP 1.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-021 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-002` — Worker can submit identity verification from the app

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `GAP-003` — `VERIFICATION_PENDING` — Admin KYC approval writes an existing document

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
app/src/main/java/com/example/ui/screens/
```

**Item 2**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 4**

```text
functions/src/index.ts
```

**Item 5**

```text
firestore.rules
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A worker can submit identity information and documents from a real screen
```

**Item 2**

```text
The submission creates worker_kyc/{uid} server-side with one canonical field vocabulary
```

**Item 3**

```text
An admin sees the submission in the queue and can approve, reject or request changes
```

**Item 4**

```text
Approval succeeds on the document that submission created (no update on a missing doc)
```

**Item 5**

```text
The worker sees the outcome
```

**Item 6**

```text
An approved worker passes isWorkerKycApproved() and can quote; an unapproved worker cannot
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: WIRED END TO END IN SOURCE, corrected from NOT_STARTED, which was stale. The chain, verified link by link at this commit: `IdentityVerificationSheet` (AccountCenterSheets.kt) shows the submission control and, since GAP-008, collects date of birth and an 18+ affirmation before the picker; `MainScreen.kt` launches the document picker and hands the URI to `SkillsExchangeViewModel.submitKycDocuments`; the view model uploads each document through `FirebaseService.uploadKycVerificationPhoto`, which fails closed on a null uid, on a blank docType, and on a path outside the owner's prefix; the paths are written to `worker_kyc/{uid}` by `submitWorkerKycApplication` together with `kycStatus: SUBMITTED`; and `SkillsExchangeRepository` records the local row ONLY after the server accepted, so a refused write cannot leave the worker believing they are under review. The upload writes `users/{uid}/guarantors/` -- the prefix the Storage create rule checks -- not `users/{uid}/kyc/`, which matters because the rule is per prefix. Two independent upload helpers exist (`uploadKycDocument` writes the `kyc` prefix, `uploadKycVerificationPhoto` writes `guarantors`) and both require the caller's uid to equal the prefix owner. STILL VERIFICATION_PENDING, not DONE: the Kotlin compiles nowhere in this environment (no Android SDK, no kotlinc), and no test exercises the Android chain -- the backend `worker_kyc` write is covered but the UI path is verified by reading, not by execution. Closing it needs CI's Android job or a device.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-003 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-003` — Admin KYC approval writes an existing document

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `GAP-002` — `VERIFICATION_PENDING` — Worker can submit identity verification from the app

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
worker_kyc has ONE field vocabulary agreed between rules, callables and Storage paths
```

**Item 2**

```text
Admin approval is an upsert or is guaranteed to follow a create
```

**Item 3**

```text
isWorkerKycApproved() needs to read only one status field
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: APPROVAL WRITES AN EXISTING DOCUMENT, and refuses to conjure one. Verified at this commit in `reviewWorkerApplication`: the handler reads `worker_kyc/{userId}` first, checks that the USER exists and throws `not-found` if not (so an approval can never create an APPROVED row for a uid that never existed -- the GAP-005 D2 defect), captures the whole prior review state (`reviewFeedback`, `reviewedAt`, `reviewedBy`) so compensation restores a previous reviewer's reason and identity rather than blanking them, and then writes through `writeIfUnchanged` conditioned on the update time it read, so a competing review aborts instead of being silently overwritten. Tests cover the conflict path, the compensation path and the 'no phantom record' case; the age gate from GAP-008 now sits after the existence check in the same handler. NOT DONE, and this is the important part: NOTHING HERE HAS EXECUTED AGAINST A REAL FIRESTORE. The suites drive a FakeFirestore, which proves the handler's logic and not that a production transaction behaves the same way; there is no emulator in this environment. The write also depends on `firestore.rules` permitting the admin path, and those rules are not emulator-verified either.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-002 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-004` — Every money-moving admin callable writes an audit record

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `GAP-005` — `VERIFICATION_PENDING` — The admin audit guard detects every gate form

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
All seven mutating admin callables write an admin_audit record
```

**Item 2**

```text
Each record identifies the administrator, the action, the target, the time and the outcome
```

**Item 3**

```text
Records are retrievable by an admin afterwards
```

**Item 4**

```text
refundEscrow and resolveSosIncident are included
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Source-verified 2026-11-24 against all four acceptance criteria; closes the stale NOT_STARTED (docs/SKILLS_EXCHANGE_REMAINING_WORK.md row GAP-004 records CLOSED via REM-077/078/079/080). AC1 every mutating admin callable audits: scripts/check_admin_audit_written.mjs reports 15 mutating admin callables that write an audit record, 13 disclosing callables that record their reads, 9 read-only classified, 42 admin-gated total; KNOWN_UNAUDITED is empty. AC2 record identifies administrator/action/target/time/outcome: all 25 recordAdminDecision call sites pass actor, reason, before and after (verified by brace-balanced extraction over index.ts; the 2 that looked reason-less use property shorthand). AC3 actor is server-derived: buildAdminAuditRecord throws when actor < 3 chars, so a mis-wired call cannot write 'admin' as the actor; the guard requires authorizeAdmin(context)-derived actors for SELF_ATTRIBUTED callables and `after`/`before` capture the outcome. AC4 retrievable by an admin afterwards: firestore.rules admin_audit is `allow read: if canReadAudit()` / `allow write: if false` (append-only, admin-readable, client-unwritable). AC5 refundEscrow included: it audits via recordAdminDecision and on failure writes an admin_audit_reconciliation marker then throws (fail-loud), with resolveSosIncident via writeSosAudit. NON-VACUITY PROVEN by mutation: renaming refundEscrow's recordAdminDecision call -> guard FAILS (1 problem, names the callable); injecting a new unclassified admin-gated mutating callable -> guard FAILS twice (unclassified + pinned 42->43). Guard wired into CI at .github/workflows/ci.yml:735. Backend 2261/2261, 142 guards green. NOT claimed: emulator verification. The Firestore emulator could not run here (firebase-tools 15.39.0 installs but the emulator JAR host storage.googleapis.com is unreachable from this sandbox and no JAR is cached), so the admin-readable path is verified from the rules source, not by an executed rules test. The concurrency/attribution emulator suite functions/test/handlers.emulator.mjs exists and is unrun. SCOPE NOTE: releaseEscrowToWorker/createMoMoPayout are NOT admin callables (the resident releases their own escrow; requireOperationalCapability is a flag/outage gate that no-ops when uid is undefined), so they are correctly outside this story; their audit work landed in the platform-fee ledger (authorisedBy/basis/reason).
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-005 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-005` — The admin audit guard detects every gate form

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/src/admin.ts
```

**Item 3**

```text
scripts/check_admin_audit_written.mjs
```

**Item 4**

```text
scripts/check_kyc_vocabulary.mjs
```

**Item 5**

```text
functions/test/callables/adminAuditFailSafe.test.mjs
```

**Item 6**

```text
functions/test/callables/reconciliationAndVersion.test.mjs
```

**Item 7**

```text
functions/test/fakeFirestoreConcurrency.test.mjs
```

**Item 8**

```text
functions/test/support/fakeFirestore.mjs
```

**Item 9**

```text
firestore.rules
```

**Item 10**

```text
rules-test/firestore.rules.test.mjs
```

**Item 11**

```text
.github/workflows/ci.yml
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
An audit write failure fails the operation (no silent success)
```

**Item 2**

```text
The guard detects authorizeAdmin, checkAdminCaller and hasAdminClaim, not only isAdmin(context)
```

**Item 3**

```text
The guard requires every admin callable to be classified as mutating or read-only
```

**Item 4**

```text
A test proves an operation fails when its audit write fails
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
node --test test/callables/adminAuditFailSafe.test.mjs -> 21/21 pass; test/fakeFirestoreConcurrency.test.mjs -> 5/5 pass (LOCAL)
```

**Item 2**

```text
node --test test/*.test.mjs test/callables/*.test.mjs -> 989/989 pass (LOCAL)
```

**Item 3**

```text
node scripts/check_admin_audit_written.mjs -> OK; removing the updateTime guard makes E1 and E1b FAIL (LOCAL)
```

**Item 4**

```text
node scripts/check_kyc_vocabulary.mjs -> OK and --selftest 7/7 (LOCAL)
```

**Item 5**

```text
NOT RUN: emulator, Firestore rules execution, Android, CI, staging, production - none available or authorised here
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTED AND LOCALLY TESTED 2026-11-24, THEN CORRECTED AFTER REVIEW; NOT APPROVED, NOT CI-, STAGING- OR DEVICE-TESTED. recordAdminDecision no longer catches-and-continues: it throws a client-safe HttpsError('internal') and logs detail server-side only. All 4 call sites were already awaited and none suppresses; a source-walking test pins that and fails if a new swallowing call site appears. Correction round (post-review, 5 defects reproduced then fixed): (1) compensation no longer overwrites a newer administrative change - the forward write is conditional on DocumentSnapshot.updateTime via writeIfUnchanged, so a decision that loses the race is never applied (value comparison was tried first and a test proved it insufficient); (2) KYC compensation restores the prior reviewFeedback/reviewedAt/reviewedBy instead of blanking them, preserving absent-vs-null; (3) resolveDispute failure paths never claim 'nothing changed' once the dispute is RESOLVED and never invite a retry of a possibly-completed refund; (4) admin_audit_reconciliation holds a durable marker (operation, entity, failure timestamp, auditStatus, compensation status, requiresManualReconciliation, reconciliationStatus), admin-read and client-unwritable in firestore.rules, and a marker that fails to persist is reported as such; (5) FakeFirestore.runTransaction now models read set, conflict, retry and bounded attempts, so it can express the lost update it previously let pass. Evidence: 21 cases in functions/test/callables/adminAuditFailSafe.test.mjs plus 5 in functions/test/fakeFirestoreConcurrency.test.mjs driving the real compiled callables; backend 989/989 (949 + 40 callables); guards 74/75 (check_lint_report needs the Gradle/Android toolchain and fails on a missing report). Both lost-update tests (E1, and E1b where the competing write stores the SAME value) were verified to fail with the updateTime guard removed. NOT RUN: emulator, rules execution, Android, CI, staging, production. NOT DONE (out of scope, belongs to GAP-004): adding audit records to the 7 mutating admin callables that write none, and widening the guard's gate detection beyond isAdmin(context). INDEPENDENT VERIFICATION (third pass, 2026-11-24) found three remaining defects and did NOT approve. (a) The updateTime token that compensation compares against is captured by a separate read AFTER the forward write (index.ts:2565, 2683, 3100), so a write landing in that gap becomes the expected token and is overwritten by compensation; reproduced on the KYC path, where a concurrent admin change was erased while the operator was told 'Nothing was changed'. (b) No reconciliation completion mechanism exists: reconciliationStatus is only ever PENDING and the collection is unwritable by every client including admins, so no administrator can mark a record reconciled and no immutable audit record of reconciliation is created. (c) before/after are accepted by recordAuditReconciliation but never persisted, and a superseded compensation is recorded as 'succeeded'. Rules for admin_audit_reconciliation were inspected and are correct (admin read, no client write, no catch-all override) but are NOT EXECUTED here: no Firebase CLI and no JDK, so the emulator could not run. THIRD CORRECTION ROUND (2026-11-24) FIXED the version race the independent review found: the token compensation trusts was previously captured by a separate read after the forward write committed, so a competing admin write in that gap became the expected token and was overwritten. writeIfUnchanged now uses DocumentReference.update(data,{lastUpdateTime}) -- a server-side compare-and-swap -- and returns WriteResult.writeTime (the commit response's per-write updateTime) as the version its own write produced; no post-write read remains. restoreIfUnchanged is itself a lastUpdateTime compare-and-swap, so a competing write (even one storing identical values) yields superseded, which is stored as its own compensationStatus and never reported as success. KYC fields restore absent-as-absent via FieldValue.delete, null-as-null, and populated exactly. Reconciliation records carry intendedBefore/After and a deterministic id (one failure = one record), and a new admin-only completeAuditReconciliation callable closes a record: validates id and a substantive note, re-checks PENDING plus immutability of the original failure fields in a transaction, writes a RECONCILIATION_COMPLETE admin_audit row, and undoes the completion if that audit fails; idempotent for the same resolution and refuses to rewrite a completed one. admin_audit_reconciliation remains client-unwritable (allow write: if false), so the callable is the only path. Evidence: backend 1004/1004 (949 + 55 callables); guards 74/75 (check_lint_report needs the Gradle/Android toolchain); 13 new tests in functions/test/callables/reconciliationAndVersion.test.mjs. NOT RUN: emulator, rules execution, CI, staging, production (no Firebase CLI, no JDK). The fake implements lastUpdateTime and writeTime, which makes the tests meaningful but does NOT prove Firestore's real concurrency behaviour. Guard widening also exposed 5 GAP-004 mutators with no audit record; they are listed in KNOWN_UNAUDITED and are NOT fixed here. FOURTH CORRECTION ROUND (2026-11-24) fixed the three independent-review findings. (1) Reconciliation dedup was millisecond-scoped (measured 46/300 = 15.3% duplicates on an immediate retry, ~100% across a realistic retry); identity is now the logical operation -- operation + entity + actor + the intended transition, canonically serialised -- and creation is an atomic runTransaction create-or-get, so concurrent retries cannot duplicate and a retry cannot overwrite stored evidence. Re-measured: 0/300. (2) completeAuditReconciliation committed its status change and its RECONCILIATION_COMPLETE audit row in two steps and reverted the former with an UNCONDITIONAL update(), which could erase a competing administrator's completion; both writes now commit in ONE transaction (recordAdminDecision accepts a caller-owned transaction, so the guard-required literal call is preserved) and there is no revert. (3) Compensation restored only existing documents, so an operation that CREATE()d a document left a phantom behind while reporting 'Nothing was changed'; ConditionalWrite now reports whether it created the document and compensation deletes it with delete({lastUpdateTime}), preserving a document another actor has touched and reporting superseded. The fake now reports updateTime === undefined for missing documents (as the real SDK does) and rolls back failed transactions atomically. Evidence: backend 1016/1016 (949 core + 67 callables); 12 full-suite runs 0 failures; R2 alone 40x 0 failures; guards 74/75 (check_lint_report needs the Gradle/Android toolchain); mutation-tested (removing each protection fails its test). NOT RUN: emulator, rules execution, CI, staging, production (no Firebase CLI, no JDK). The fake models lastUpdateTime/writeTime/atomicity but does NOT prove Firestore's real concurrency behaviour. REFUND PATH TRACED 2026-11-24 (the money path this story's 'audit must not be swallowed' rule matters most on). `refundEscrow` is the reference implementation and is correct: it calls `requireCapability(context, "payment.refund")` (not a flat admin claim), runs the provider request FIRST because that is where the duplicate defence lives, and audits only afterwards -- deliberately, since auditing first would let a duplicate request take the claim and then fail. When the audit write fails it records an `admin_audit_reconciliation` marker with `externalEffectPossible: true` and THROWS, telling the operator the refund stands rather than returning success with no row. Amount is client-supplied but cannot over-refund: `decideRefund` (functions/src/refund.ts) rejects no-settled-payment, non-SUCCESS status, non-finite/<=0, and requested > settled. Duplicate prevention is stronger than the comment that describes it: the doc comment says the claim id 'is derived from the job and the amount', but `refundClaimId(jobId)` returns `REFUND-<jobId>` -- job-scoped only. That is the correct behaviour (two different partial amounts cannot both settle against one collection) and the comment understates it rather than the code over-claiming. `claimRefund` treats ONLY gRPC code 6 as already-claimed and rethrows everything else, so a permission or availability error is never reported to an admin as 'a refund already exists'. `releaseRefundClaim` runs only on an explicit non-2xx provider answer (a provable no-money-moved); a network throw propagates and leaves the claim held, which fails safe against a second refund. `cancelJob` correctly does NOT move money: it writes `refundAuthority: "ADMIN"` when funds are locked and its returned message says an operator releases refunds, never that money moved. Note `refundAuthority` is written and read by nothing -- it is a marker for operators/reconciliation, not an enforcement gate, and this note does not treat it as one.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
IMPLEMENTED AND LOCALLY TESTED 2026-11-24, THEN CORRECTED AFTER REVIEW; NOT APPROVED, NOT CI-, STAGING- OR DEVICE-TESTED. recordAdminDecision no longer catches-and-continues: it throws a client-safe HttpsError('internal') and logs detail server-side only. All 4 call sites were already awaited and none suppresses; a source-walking test pins that and fails if a new swallowing call site appears. Correction round (post-review, 5 defects reproduced then fixed): (1) compensation no longer overwrites a newer administrative change - the forward write is conditional on DocumentSnapshot.updateTime via writeIfUnchanged, so a decision that loses the race is never applied (value comparison was tried first and a test proved it insufficient); (2) KYC compensation restores the prior reviewFeedback/reviewedAt/reviewedBy instead of blanking them, preserving absent-vs-null; (3) resolveDispute failure paths never claim 'nothing changed' once the dispute is RESOLVED and never invite a retry of a possibly-completed refund; (4) admin_audit_reconciliation holds a durable marker (operation, entity, failure timestamp, auditStatus, compensation status, requiresManualReconciliation, reconciliationStatus), admin-read and client-unwritable in firestore.rules, and a marker that fails to persist is reported as such; (5) FakeFirestore.runTransaction now models read set, conflict, retry and bounded attempts, so it can express the lost update it previously let pass. Evidence: 21 cases in functions/test/callables/adminAuditFailSafe.test.mjs plus 5 in functions/test/fakeFirestoreConcurrency.test.mjs driving the real compiled callables; backend 989/989 (949 + 40 callables); guards 74/75 (check_lint_report needs the Gradle/Android toolchain and fails on a missing report). Both lost-update tests (E1, and E1b where the competing write stores the SAME value) were verified to fail with the updateTime guard removed. NOT RUN: emulator, rules execution, Android, CI, staging, production. NOT DONE (out of scope, belongs to GAP-004): adding audit records to the 7 mutating admin callables that write none, and widening the guard's gate detection beyond isAdmin(context). INDEPENDENT VERIFICATION (third pass, 2026-11-24) found three remaining defects and did NOT approve. (a) The updateTime token that compensation compares against is captured by a separate read AFTER the forward write (index.ts:2565, 2683, 3100), so a write landing in that gap becomes the expected token and is overwritten by compensation; reproduced on the KYC path, where a concurrent admin change was erased while the operator was told 'Nothing was changed'. (b) No reconciliation completion mechanism exists: reconciliationStatus is only ever PENDING and the collection is unwritable by every client including admins, so no administrator can mark a record reconciled and no immutable audit record of reconciliation is created. (c) before/after are accepted by recordAuditReconciliation but never persisted, and a superseded compensation is recorded as 'succeeded'. Rules for admin_audit_reconciliation were inspected and are correct (admin read, no client write, no catch-all override) but are NOT EXECUTED here: no Firebase CLI and no JDK, so the emulator could not run. THIRD CORRECTION ROUND (2026-11-24) FIXED the version race the independent review found: the token compensation trusts was previously captured by a separate read after the forward write committed, so a competing admin write in that gap became the expected token and was overwritten. writeIfUnchanged now uses DocumentReference.update(data,{lastUpdateTime}) -- a server-side compare-and-swap -- and returns WriteResult.writeTime (the commit response's per-write updateTime) as the version its own write produced; no post-write read remains. restoreIfUnchanged is itself a lastUpdateTime compare-and-swap, so a competing write (even one storing identical values) yields superseded, which is stored as its own compensationStatus and never reported as success. KYC fields restore absent-as-absent via FieldValue.delete, null-as-null, and populated exactly. Reconciliation records carry intendedBefore/After and a deterministic id (one failure = one record), and a new admin-only completeAuditReconciliation callable closes a record: validates id and a substantive note, re-checks PENDING plus immutability of the original failure fields in a transaction, writes a RECONCILIATION_COMPLETE admin_audit row, and undoes the completion if that audit fails; idempotent for the same resolution and refuses to rewrite a completed one. admin_audit_reconciliation remains client-unwritable (allow write: if false), so the callable is the only path. Evidence: backend 1004/1004 (949 + 55 callables); guards 74/75 (check_lint_report needs the Gradle/Android toolchain); 13 new tests in functions/test/callables/reconciliationAndVersion.test.mjs. NOT RUN: emulator, rules execution, CI, staging, production (no Firebase CLI, no JDK). The fake implements lastUpdateTime and writeTime, which makes the tests meaningful but does NOT prove Firestore's real concurrency behaviour. Guard widening also exposed 5 GAP-004 mutators with no audit record; they are listed in KNOWN_UNAUDITED and are NOT fixed here. FOURTH CORRECTION ROUND (2026-11-24) fixed the three independent-review findings. (1) Reconciliation dedup was millisecond-scoped (measured 46/300 = 15.3% duplicates on an immediate retry, ~100% across a realistic retry); identity is now the logical operation -- operation + entity + actor + the intended transition, canonically serialised -- and creation is an atomic runTransaction create-or-get, so concurrent retries cannot duplicate and a retry cannot overwrite stored evidence. Re-measured: 0/300. (2) completeAuditReconciliation committed its status change and its RECONCILIATION_COMPLETE audit row in two steps and reverted the former with an UNCONDITIONAL update(), which could erase a competing administrator's completion; both writes now commit in ONE transaction (recordAdminDecision accepts a caller-owned transaction, so the guard-required literal call is preserved) and there is no revert. (3) Compensation restored only existing documents, so an operation that CREATE()d a document left a phantom behind while reporting 'Nothing was changed'; ConditionalWrite now reports whether it created the document and compensation deletes it with delete({lastUpdateTime}), preserving a document another actor has touched and reporting superseded. The fake now reports updateTime === undefined for missing documents (as the real SDK does) and rolls back failed transactions atomically. Evidence: backend 1016/1016 (949 core + 67 callables); 12 full-suite runs 0 failures; R2 alone 40x 0 failures; guards 74/75 (check_lint_report needs the Gradle/Android toolchain); mutation-tested (removing each protection fails its test). NOT RUN: emulator, rules execution, CI, staging, production (no Firebase CLI, no JDK). The fake models lastUpdateTime/writeTime/atomicity but does NOT prove Firestore's real concurrency behaviour. REFUND PATH TRACED 2026-11-24 (the money path this story's 'audit must not be swallowed' rule matters most on). `refundEscrow` is the reference implementation and is correct: it calls `requireCapability(context, "payment.refund")` (not a flat admin claim), runs the provider request FIRST because that is where the duplicate defence lives, and audits only afterwards -- deliberately, since auditing first would let a duplicate request take the claim and then fail. When the audit write fails it records an `admin_audit_reconciliation` marker with `externalEffectPossible: true` and THROWS, telling the operator the refund stands rather than returning success with no row. Amount is client-supplied but cannot over-refund: `decideRefund` (functions/src/refund.ts) rejects no-settled-payment, non-SUCCESS status, non-finite/<=0, and requested > settled. Duplicate prevention is stronger than the comment that describes it: the doc comment says the claim id 'is derived from the job and the amount', but `refundClaimId(jobId)` returns `REFUND-<jobId>` -- job-scoped only. That is the correct behaviour (two different partial amounts cannot both settle against one collection) and the comment understates it rather than the code over-claiming. `claimRefund` treats ONLY gRPC code 6 as already-claimed and rethrows everything else, so a permission or availability error is never reported to an admin as 'a refund already exists'. `releaseRefundClaim` runs only on an explicit non-2xx provider answer (a provable no-money-moved); a network throw propagates and leaves the claim held, which fails safe against a second refund. `cancelJob` correctly does NOT move money: it writes `refundAuthority: "ADMIN"` when funds are locked and its returned message says an operator releases refunds, never that money moved. Note `refundAuthority` is written and read by nothing -- it is a marker for operators/reconciliation, not an enforcement gate, and this note does not treat it as one.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-006` — Role-based operator authorization replaces the claim boolean

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: Firestore emulator: no assertion has ever executed. Needs a host that can reach storage.googleapis.com (or a cached emulator jar); command is `npx firebase emulators:exec --only firestore --project <id> "npm run test:rules"`.; Android: `:app:assembleDebug` has never run. Needs the Android SDK and network access to dl.google.com and repo.maven.apache.org.. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `GAP-005` — `VERIFICATION_PENDING` — The admin audit guard detects every gate form

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/adminRoles.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
functions/test/adminRoles.test.mjs
```

**Item 4**

```text
functions/test/callables/
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
All gated callables authorize through adminRoles.authorize
```

**Item 2**

```text
Provisioned roles exist per administrator
```

**Item 3**

```text
A KYC reviewer is refused a refund and a dispute decision
```

**Item 4**

```text
Every one of the 16 gated callables authorizes through authorize(actor, capability)
```

**Item 5**

```text
The admin claim remains authentication only
```

**Item 6**

```text
A KYC reviewer cannot decide a dispute or refund money
```

**Item 7**

```text
A KYC reviewer is refused an admin operation it does not hold the capability for
```

**Item 8**

```text
Every gated callable records the acting capability in its audit row
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
RULES WIRING DONE AND EXECUTED; EMULATOR AND ANDROID STILL UNPROVEN. THE DEFECT THIS PHASE CLOSED: SEC-010 added nine role helpers, documented them, and wired FOUR of them into nothing -- `canReadPayments()`, `canReadAccounts()`, `hasMalformedRoles()` and `isPrivatePhotoPath()` were called by no rule. Because `canReadPayments()` was dead, all NINE money collections (payouts, wallet_entries, wallets, wallet_withdrawals, platform_fees, reconciliation_reports, refunds, momo_transactions, momo_payouts) were gated on the flat `isAdmin()`, so every one of the seven roles could read the full ledger -- including support_officer and read_only_auditor. That is the brief's own example ('a verification officer must not automatically have payment administration permissions') violated in production. Measured wider: 49 administrative `allow` statements across 39 collections. WHAT IS NOW TRUE: zero administrative `allow` statements remain on flat `isAdmin()`. Nine new helpers were added and every one was written against GRANTS in adminRoles.ts rather than from the role names -- which mattered, because my first draft put dispute_investigator in canReadIncidents and payment_administrator in canReconcileAudit, and the parity test caught both. `isPrivatePhotoPath` was DELETED rather than wired: the collections whose paths it validated are `allow write: if false`, the Admin SDK bypasses rules for them, so a path predicate there could never run; the real check is in submitGuarantorVerification and in storage.rules. `hasMalformedRoles()` is now wired into the platform_config write, the one statement where 'legacy token' and 'corrupt token' must differ. WHY THE LEGACY ADMINISTRATOR LOSES NOTHING: every helper falls through to !request.auth.token.keys().hasAny(['adminRoles']), which is true for a token with no adminRoles claim, so {admin: true} still resolves to all seven roles exactly as actorFromToken does. The blast radius is confined to ROLE-SCOPED tokens -- the ones the provisioning CLI writes. This is asserted for all 28 wired collections individually, not argued. EVIDENCE, EXECUTED: (a) rulesCollectionRoleMatrix.test.mjs, 10 tests over every (collection, role) pair, reading role lists out of firestore.rules instead of restating them, asserting the rules' answer equals GRANTS for every pair; (b) firestoreRulesRoleParity.test.mjs, 15 tests; (c) check_firestore_rules_admin_gating.mjs with a 6-case selftest; (d) Kotlin: the rules-reading test FirestoreUsersReadPrivacyTest was COMPILED with Kotlin 2.2.10 and its 4 assertions EXECUTED against the live rules file, via a new verification/kotlin-check/run-rules-tests.sh. MUTATION-TESTED, five defects injected and all five killed: money back to isAdmin(); support_officer added to KYC; read_only_auditor given audit.reconcile; a fifth dead helper; users/{uid} made world-readable. THE TESTS THEMSELVES HAD A BUG: the collection matrix initially PASSED when payouts was reverted to isAdmin(), because every assertion read the role list out of the helper rather than checking which helper the rule calls -- a test that reads its own expectation. A wiring assertion was added and the mutation then died. Similarly, a comment of mine containing the literal text 'match /users/{userId}' became the anchor that check_rules_field_parity anchored on, so it read a comment as a rule; fixed at the comment, not by loosening the guard. NOT PROVEN, AND NOT CLAIMED: (1) FIRESTORE EMULATOR -- the x-assertion suite still has never executed anywhere. The emulator jar is fetched from storage.googleapis.com, which this environment cannot reach (verified 000 this phase; also no mirror on npm, PyPI or GitHub; firebase-tools and a JDK ARE present, so the jar is the sole remaining blocker and the failure is exactly 'Failed to make request to .../cloud-firestore-emulator-v1.22.0.jar'). The Storage emulator downloads a binary from the same class of host. So the JS-evaluated predicates are not proof that Firestore's own evaluator agrees: get() calls, list membership and field masks are the emulator's job. (2) ANDROID -- the Gradle build cannot run (no SDK, and dl.google.com / repo.maven.apache.org / services.gradle.org all 000). One Kotlin file was compiled and executed via the npm Kotlin compiler; the rest of the module has not been assembled, and `:app:assembleDebug` has never run. (3) DEPLOYMENT -- nothing is deployed. Narrowing these rules revokes real access on deploy, so deployment is a production decision requiring owner approval and a token inventory, not part of this milestone.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `open_items`

```text
Firestore emulator: no assertion has ever executed. Needs a host that can reach storage.googleapis.com (or a cached emulator jar); command is `npx firebase emulators:exec --only firestore --project <id> "npm run test:rules"`.
```

- Source field: `open_items`

```text
Android: `:app:assembleDebug` has never run. Needs the Android SDK and network access to dl.google.com and repo.maven.apache.org.
```

- Source field: `open_items`

```text
Deployment: the rules are not deployed. Narrowing 49 statements changes who can read the money books, KYC documents and chat, so a production token inventory must confirm how many live tokens carry adminRoles before this ships.
```

- Source field: `status_note`

```text
AUTHORITATIVE story for role-based operator authorization. INT-015 describes the same work at P1; it is retained as COVERED BY this story rather than deleted, so its acceptance criteria and history survive and the INT area count stays correct. Do not work INT-015 separately.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: GAP-005 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 8 recorded acceptance items, 4 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-009` — Prohibited services policy

- **Status:** `IN_PROGRESS`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `GAP-008` — `DONE` — Age confirmation at registration

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A prohibited-service list exists and is enforced in the taxonomy
```

**Item 2**

```text
A job in a prohibited category cannot be posted
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
evidence: ENFORCEMENT AT THE ONLY POINT THAT CAN REFUSE A JOB, plus a backstop for what the rules cannot express. What exists now, verified by execution at this commit: `functions/src/prohibitedServices.ts` carries PROHIBITED_RULES -- 33 whole terms across 6 categories (weapons, drugs, forgery, adult, wildlife, gambling) -- and `screenForProhibitedServices`, which scans title AND description because the benign part of an offer is usually in the title. `containsWholeTerm` bounds a term on both sides of the FOLDED text (NFD-stripped, lowercased) with `(?<![a-z0-9])term(?![a-z0-9])`, so `grenadefree` and `pistolwhip` are allowed (paint finish, fitness class) while `pistol` in a sentence is caught. 11 tests in `functions/test/prohibitedServices.test.mjs`: glued terms, punctuation boundaries, accents (`pístol`/`PÍSTOL`/`pistól` all refused), title-vs-description independence, empty/malformed input, determinism, and a policy-integrity test that every term is stored in folded form (a term with a capital or accent can NEVER match, so it is a silent no-op). ENFORCEMENT: the app writes `jobs` straight to Firestore (`FirebaseService.syncJobToFirestore`), so a callable cannot refuse a posting -- by the time the server sees the document it already exists. `firestore.rules` therefore carries `describesProhibitedService()` on `allow create`, enforced by `aTermAppearsIn`, which expresses the boundary in RE2 as four alternatives using `[^a-z0-9]` (RE2 has no lookarounds and `matches()` is a full match, hence the leading `.*`). BACKSTOP: RE2 cannot fold diacritics, so `pístol` passes the rules; `onJobContentModeration` (functions/src/jobContentModeration.ts + the trigger in index.ts) runs the real policy on every created job and marks a missed posting `moderationStatus: 'REFUSED'`, invisible, for operator review. It flags rather than deletes because a create trigger cannot refuse the write, a delete would destroy the evidence of a write that beat the rules, and a false positive would destroy a real person's job. 9 tests cover clean/refused/title-only/description-only/accent/glued-term/idempotent-retry/empty-doc/field-coverage. THE MARKER IS SERVER-OWNED: `moderationStatus` and its five companions are added to `serverOwnedJobFieldsTouched`, so the poster cannot clear the decision, and `scripts/check_moderation_marker_is_server_owned.mjs` reads the trigger's own patch literal and fails if the rules stop protecting one of its fields (mutation-verified). PARITY IS ENFORCED BY EXECUTION, NOT BY COMPARING LISTS: `scripts/check_prohibited_services_parity.mjs` transcribes the rules matcher, RUNS both matchers over 15 probe strings and fails on any disagreement; it also refuses a rules matcher whose shape it does not recognise rather than comparing approximately. Three mutations were each confirmed to fail it: a space-only matcher (allows `pistol?`), an unbounded matcher (refuses `grenadefree`), and a dropped term. THE DIACRITIC DIVERGENCE IS DECLARED, NOT HIDDEN: it is listed in EXPECTED_DIVERGENCES with the reason each side is acceptable, and the guard asserts the divergence still exists, so the note cannot rot into a false claim of full agreement. WHAT IS NOT DONE, and why this is IN_PROGRESS not DONE: (1) the rules have NEVER been executed by a Firebase Rules Engine -- all verification here is transcription plus simulation, so `describesProhibitedService()` is reasoned and mutation-tested but NOT emulator-verified; (2) the backstop's containment depends on readers filtering on `moderationStatus`/`isVisible`, and I could not locate the worker browse query in this tree to prove an unmoderated job never appears in a feed; (3) the correct long-term design is to create jobs through a callable, which makes the policy refuse BEFORE the write and makes the diacritic gap moot -- that is a larger change than this environment can verify.

2026-11-24: item (2) above is RESOLVED, and resolving it found a real defect. The concern was that the backstop's containment depends on readers filtering on `moderationStatus`/`isVisible`. Checking every reader turned up the QUOTE PATH, which filtered on neither: the `job_quotes` create rule required `status in ['REQUESTED','QUOTED']`, and `onJobContentModeration` deliberately does NOT change `status` -- it sets `moderationStatus: 'REFUSED'` and `isVisible: false` and leaves the job 'REQUESTED'. So the check was TRUE for exactly the postings the platform had screened out, and a worker could take a financial stake in a job the platform had refused to carry. FIXED in `firestore.rules`: the create rule now also requires `moderationStatus != 'REFUSED'` and `isVisible == true`, BOTH read with `.get(key, default)` so that a posting predating moderation (which carries neither field) still opens for quotes -- a `false` default would have closed the quote path on the entire existing board, which is a worse failure than the one being fixed. TWO emulator tests (rules suite 180 -> 182), including the control that the SAME quote against an ordinary open job is accepted: without it, a rule that denied every quote would pass. NEW GUARD `scripts/check_moderation_is_enforced.mjs` (4 selftest corruptions, all caught): it pins the READ side, where the existing `check_moderation_marker_is_server_owned.mjs` pins the WRITE side -- a marker nobody reads is as useless as one anybody can clear, and that guard's own comment had claimed `isVisible` "is not what keeps a refused job off the board", which was the false half. The guard extracts the quote rule's own text rather than grepping the file, because `moderationStatus` also appears in the server-owned field list and a whole-file grep would pass while the rule read nothing (the grep-hit-is-not-a-caller trap). Also corrected that comment in the write-side guard. STILL NOT DONE, unchanged: (1) no Firebase Rules Engine has ever executed these rules here (the emulator tests above are CI's job, not this sandbox's); (3) the long-term fix -- creating jobs through a callable so the policy refuses BEFORE the write -- remains a larger change. Status stays IN_PROGRESS on (1) and (3).

2026-11-24 (EMULATOR EVIDENCE): the "never executed by a Firebase Rules Engine" caveat above is now RESOLVED for the quote-path fix. CI run on `4055a47` ran the `Firestore rules tests (emulator)` job GREEN with `# tests 195 / # pass 182`, which includes the two GAP-009 tests. So `describesProhibitedService()` is still transcription-plus-simulation (that one is a rules FUNCTION whose RE2 behaviour no emulator test isolates), but the ENFORCEMENT half -- "a job the content moderator refused cannot be quoted on" -- is emulator-verified, not reasoned. The remaining AC3 item is unchanged: creating jobs through a callable so the policy refuses BEFORE the write is still the correct long-term shape and still a larger change.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
evidence: ENFORCEMENT AT THE ONLY POINT THAT CAN REFUSE A JOB, plus a backstop for what the rules cannot express. What exists now, verified by execution at this commit: `functions/src/prohibitedServices.ts` carries PROHIBITED_RULES -- 33 whole terms across 6 categories (weapons, drugs, forgery, adult, wildlife, gambling) -- and `screenForProhibitedServices`, which scans title AND description because the benign part of an offer is usually in the title. `containsWholeTerm` bounds a term on both sides of the FOLDED text (NFD-stripped, lowercased) with `(?<![a-z0-9])term(?![a-z0-9])`, so `grenadefree` and `pistolwhip` are allowed (paint finish, fitness class) while `pistol` in a sentence is caught. 11 tests in `functions/test/prohibitedServices.test.mjs`: glued terms, punctuation boundaries, accents (`pístol`/`PÍSTOL`/`pistól` all refused), title-vs-description independence, empty/malformed input, determinism, and a policy-integrity test that every term is stored in folded form (a term with a capital or accent can NEVER match, so it is a silent no-op). ENFORCEMENT: the app writes `jobs` straight to Firestore (`FirebaseService.syncJobToFirestore`), so a callable cannot refuse a posting -- by the time the server sees the document it already exists. `firestore.rules` therefore carries `describesProhibitedService()` on `allow create`, enforced by `aTermAppearsIn`, which expresses the boundary in RE2 as four alternatives using `[^a-z0-9]` (RE2 has no lookarounds and `matches()` is a full match, hence the leading `.*`). BACKSTOP: RE2 cannot fold diacritics, so `pístol` passes the rules; `onJobContentModeration` (functions/src/jobContentModeration.ts + the trigger in index.ts) runs the real policy on every created job and marks a missed posting `moderationStatus: 'REFUSED'`, invisible, for operator review. It flags rather than deletes because a create trigger cannot refuse the write, a delete would destroy the evidence of a write that beat the rules, and a false positive would destroy a real person's job. 9 tests cover clean/refused/title-only/description-only/accent/glued-term/idempotent-retry/empty-doc/field-coverage. THE MARKER IS SERVER-OWNED: `moderationStatus` and its five companions are added to `serverOwnedJobFieldsTouched`, so the poster cannot clear the decision, and `scripts/check_moderation_marker_is_server_owned.mjs` reads the trigger's own patch literal and fails if the rules stop protecting one of its fields (mutation-verified). PARITY IS ENFORCED BY EXECUTION, NOT BY COMPARING LISTS: `scripts/check_prohibited_services_parity.mjs` transcribes the rules matcher, RUNS both matchers over 15 probe strings and fails on any disagreement; it also refuses a rules matcher whose shape it does not recognise rather than comparing approximately. Three mutations were each confirmed to fail it: a space-only matcher (allows `pistol?`), an unbounded matcher (refuses `grenadefree`), and a dropped term. THE DIACRITIC DIVERGENCE IS DECLARED, NOT HIDDEN: it is listed in EXPECTED_DIVERGENCES with the reason each side is acceptable, and the guard asserts the divergence still exists, so the note cannot rot into a false claim of full agreement. WHAT IS NOT DONE, and why this is IN_PROGRESS not DONE: (1) the rules have NEVER been executed by a Firebase Rules Engine -- all verification here is transcription plus simulation, so `describesProhibitedService()` is reasoned and mutation-tested but NOT emulator-verified; (2) the backstop's containment depends on readers filtering on `moderationStatus`/`isVisible`, and I could not locate the worker browse query in this tree to prove an unmoderated job never appears in a feed; (3) the correct long-term design is to create jobs through a callable, which makes the policy refuse BEFORE the write and makes the diacritic gap moot -- that is a larger change than this environment can verify.

2026-11-24: item (2) above is RESOLVED, and resolving it found a real defect. The concern was that the backstop's containment depends on readers filtering on `moderationStatus`/`isVisible`. Checking every reader turned up the QUOTE PATH, which filtered on neither: the `job_quotes` create rule required `status in ['REQUESTED','QUOTED']`, and `onJobContentModeration` deliberately does NOT change `status` -- it sets `moderationStatus: 'REFUSED'` and `isVisible: false` and leaves the job 'REQUESTED'. So the check was TRUE for exactly the postings the platform had screened out, and a worker could take a financial stake in a job the platform had refused to carry. FIXED in `firestore.rules`: the create rule now also requires `moderationStatus != 'REFUSED'` and `isVisible == true`, BOTH read with `.get(key, default)` so that a posting predating moderation (which carries neither field) still opens for quotes -- a `false` default would have closed the quote path on the entire existing board, which is a worse failure than the one being fixed. TWO emulator tests (rules suite 180 -> 182), including the control that the SAME quote against an ordinary open job is accepted: without it, a rule that denied every quote would pass. NEW GUARD `scripts/check_moderation_is_enforced.mjs` (4 selftest corruptions, all caught): it pins the READ side, where the existing `check_moderation_marker_is_server_owned.mjs` pins the WRITE side -- a marker nobody reads is as useless as one anybody can clear, and that guard's own comment had claimed `isVisible` "is not what keeps a refused job off the board", which was the false half. The guard extracts the quote rule's own text rather than grepping the file, because `moderationStatus` also appears in the server-owned field list and a whole-file grep would pass while the rule read nothing (the grep-hit-is-not-a-caller trap). Also corrected that comment in the write-side guard. STILL NOT DONE, unchanged: (1) no Firebase Rules Engine has ever executed these rules here (the emulator tests above are CI's job, not this sandbox's); (3) the long-term fix -- creating jobs through a callable so the policy refuses BEFORE the write -- remains a larger change. Status stays IN_PROGRESS on (1) and (3).

2026-11-24 (EMULATOR EVIDENCE): the "never executed by a Firebase Rules Engine" caveat above is now RESOLVED for the quote-path fix. CI run on `4055a47` ran the `Firestore rules tests (emulator)` job GREEN with `# tests 195 / # pass 182`, which includes the two GAP-009 tests. So `describesProhibitedService()` is still transcription-plus-simulation (that one is a rules FUNCTION whose RE2 behaviour no emulator test isolates), but the ENFORCEMENT half -- "a job the content moderator refused cannot be quoted on" -- is emulator-verified, not reasoned. The remaining AC3 item is unchanged: creating jobs through a callable so the policy refuses BEFORE the write is still the correct long-term shape and still a larger change.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-011` — Payment receipts

- **Status:** `IMPLEMENTING`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A receipt exists for each confirmed collection and refund, and not for failed payments
```

**Item 2**

```text
The payer can read their own receipt and full transaction history
```

**Item 3**

```text
Duplicate provider callbacks do not create duplicate transactions or receipts
```

**Item 4**

```text
A receipt states reference, job, amount, platform fee, provider amount, status, method, date and parties
```

**Item 5**

```text
Refund information appears where applicable
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Source review 2026-11-24: collection receipts are written with verified collection-success and escrow evidence in the confirmation transaction; payer-scoped history/detail callables, Firestore payer reads, and Android history/detail UI are present. The refund receipt schema and transactional commit helper are also present, including payer/collection/job/provider-reference/amount/currency/escrow binding, replay, collision, and terminal-state checks. HOWEVER, no trusted refund-specific MTN status adapter is implemented or wired. `refreshRefundStatus` returns NEEDS_RECONCILIATION while REFUNDS_ENABLED and VERIFIED_REFUND_STATUS_SUPPORTED are false; its legacy query targets the original collection reference and produces collection_status, never refund-specific REFUND_STATUS evidence. Therefore no trusted refund receipt can currently be committed through the live flow. Before any adapter is considered, obtain current authoritative MTN documentation or written MTN confirmation that a refund-specific status operation exists; verify its request/response contract, authentication mechanism, and status semantics, with evidence bound to the exact refund reference, amount, and currency. Only then consider an independently reviewed adapter and owner-authorized provider-backed acceptance. The existing original-collection query is not refund evidence. Do not make provider calls, synthesize confirmation, or enable refunds without that evidence and authorization. Local source-tree checks on 2026-11-24 pass (`npm run build`, `npm run lint`, `npm test` 3015/3015, `npm run test:coverage` 2367/2367 with the 90/80/90 floor, and `npm run test:callables` 648/648); these do not provide MTN refund evidence. At exact PR head 924cc54993ee83081ef4169ff09424846cb56134, Android PR run 51978318988 passed; CI PR run 51978318999 passed after rerunning its failed handler job; independent same-SHA push runs 51978313712 (CI) and 51978313731 (Android) also passed. The first handler attempt failed in the concurrent collection-confirmation/receipt test with `INVALID_ARGUMENT: Transaction is invalid or closed`; the rerun and independent push passed, but the cause is unconfirmed and the initial failure remains part of the evidence. These runs verify the code and emulator contract, not the missing trusted refund-status adapter or provider-backed acceptance. Status remains IMPLEMENTING.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-013` — Provider response to a review

- **Status:** `NOT_STARTED`
- **Priority:** `P2`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `GAP-012` — `DONE` — Review moderation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A provider can post one response per review
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-015` — Dispute appeals

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `INT-008` — `DONE` — Migrate dispute fields additively without stranding live rows

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A decided dispute can be appealed once
```

**Item 2**

```text
The appeal goes to a different decider
```

**Item 3**

```text
An overturned appeal keeps the original decision on record
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Source review 2026-11-24: the live appeal callable uses server-side party/date eligibility and stable request IDs; a Firestore transaction owns each dispute transition and its admin_audit row. Appeal decisions reject both parties and the original resolver using server-owned resolution provenance. Overturn preserves the original resolver/type/amount/time in the appeal snapshot and audit, clears transient settlement fields, and recuses the original resolver. Customer UI uses party-scoped server pending/final status; after submission the ViewModel reads back and confirms only matching submitting party, exact request ID, grounds, and PENDING state. Fake-Firestore tests cover idempotency, races, and audit rollback; the new real Firestore handler emulator test exercises concurrent raises and decisions with one winner and one audit per transition. Local Functions build/lint, full 3015-test suite, 2367-test coverage gate, and 648-test callable subset pass on 2026-11-24. The handler/emulator and Android tests were not run locally because Java/JDK, Firebase CLI, Android SDK, and a local emulator are absent. Exact-head hosted verification at PR head 924cc54993ee83081ef4169ff09424846cb56134 passed after a handler-job retry: CI PR run 51978318999 (including Firestore handler/rules, backend build/full/coverage, docs, Auth/SOS emulator, catalogue, secret scan, and supply chain) and Android PR run 51978318988 (Kotlin compile, JVM/Robolectric suite, lint/coverage, release R8). Independent same-SHA push runs 51978313712 (CI) and 51978313731 (Android) also passed. The first PR CI attempt failed in the concurrent collection-confirmation/receipt test (`functions/test/handlers.emulator.mjs:467`, `INVALID_ARGUMENT: Transaction is invalid or closed`); the same-SHA rerun and independent push passed, but the failure cause has not been established and remains recorded. The server emulator tests cover one appeal, independent decider, original-decision retention, and a single audit per winning transition. A dedicated authenticated Android customer-flow/device test (submission plus server read-back) has not been recorded; keep VERIFICATION_PENDING until that specific verification is complete. No appeal transition itself moves money.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-016` — Administrative web dashboard

- **Status:** `NOT_STARTED`
- **Priority:** `P2`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `GAP-006` — `VERIFICATION_PENDING` — Role-based operator authorization replaces the claim boolean

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Operators work from a web console
```

**Item 2**

```text
Console actions are audited through the same callables
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-006 (VERIFICATION_PENDING).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: GAP-006 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `GAP-017` — Crash and ANR telemetry

- **Status:** `NOT_STARTED`
- **Priority:** `P2`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `GAP-023` — `NOT_STARTED` — DPIA and data-collector registration

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Uncaught exceptions are reported without PII
```

**Item 2**

```text
A privacy review approved the reporter
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-023 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: GAP-023 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-018` — Release signing and Play artifact

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A release AAB is signed with a key held outside the repository
```

**Item 2**

```text
The artifact installs on a real device
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-019` — Supervised end-to-end pilot on real devices

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `GAP-001` — `NOT_STARTED` — Deploy rules, indexes and functions to a real Firebase project
- `GAP-002` — `VERIFICATION_PENDING` — Worker can submit identity verification from the app
- `GAP-003` — `VERIFICATION_PENDING` — Admin KYC approval writes an existing document
- `INT-001` — `NOT_STARTED` — Bring posted jobs into the dispatch status vocabulary
- `INT-002` — `NOT_STARTED` — Write the dispatchEnabled opt-in

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
One real job completes from post to payment release on two devices
```

**Item 2**

```text
Both roles and one admin are exercised
```

**Item 3**

```text
Every step is observed, not inferred
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-001 (NOT_STARTED), GAP-002 (VERIFICATION_PENDING), GAP-003 (VERIFICATION_PENDING), INT-001 (NOT_STARTED), INT-002 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-020` — Accessibility pass with a screen reader

- **Status:** `NOT_STARTED`
- **Priority:** `P2`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
TalkBack can complete registration, posting, quoting and payment
```

**Item 2**

```text
Contrast and target sizes are measured on device
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-021` — MTN MoMo sandbox verification

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Collection, confirmation, release and refund each succeed against the sandbox
```

**Item 2**

```text
A duplicate request does not double-charge
```

**Item 3**

```text
A failure produces NEEDS_RECONCILIATION, not a fabricated success
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-022` — Escrow legal characterisation

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Written confirmation of whether holding customer funds requires a licence
```

**Item 2**

```text
Written confirmation that the merchant agreement permits third-party payout
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-023` — DPIA and data-collector registration

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A DPIA exists for identity, location and payment data
```

**Item 2**

```text
Registration with the Personal Data Protection Office is recorded
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XS — 0.5–1 engineer-day",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-024` — Published, lawyer-reviewed Terms and Privacy Notice

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `GAP-023` — `NOT_STARTED` — DPIA and data-collector registration

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
A Terms and Conditions document and a Privacy Notice exist and are reviewed by a qualified Ugandan lawyer
```

**Item 2**

```text
Both are displayed in the app before acceptance
```

**Item 3**

```text
Acceptance records the document version and timestamp server-side
```

**Item 4**

```text
Marketing consent is separate and optional, and can be withdrawn
```

**Item 5**

```text
Data access, correction and deletion workflows are documented and reachable
```

**Item 6**

```text
Retention periods, age requirements and prohibited services are stated
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
see docs/SKILLS_EXCHANGE_REMAINING_WORK.md phase for the test
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Re-verified 2026-11-24: docs/legal/ holds only UGANDA_COMPLIANCE_REGISTER.md; no Terms or Privacy Notice exists in the repo or as an app asset. Consent IS recorded server-side (recordConsent:4916, version 2026-11-19, merge:false, withdrawal supported). Evidence: docs/TOP_10_GAPS_IMPLEMENTATION_STATUS.md GAP 10.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `dependencies`

```text
Unfinished dependencies: GAP-023 (NOT_STARTED).
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: GAP-023 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `GAP-025` — Job status vocabulary and dispatchEnabled are consistent end to end

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
app/src/main/java/com/example/util/JobStatusVocabulary.kt
```

**Item 2**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 3**

```text
functions/src/index.ts
```

**Item 4**

```text
firestore.rules
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
One canonical status vocabulary is defined and enforced by a guard
```

**Item 2**

```text
Posting a job writes dispatchEnabled true when the client opts in
```

**Item 3**

```text
The sweep selects a newly posted job
```

**Item 4**

```text
An eligible verified electrician receives the opportunity; a plumber and a mechanic do not
```

**Item 5**

```text
Unverified, suspended and unavailable workers are excluded
```

**Item 6**

```text
Duplicate notifications are prevented and failed notifications are handled
```

**Item 7**

```text
A job without GPS coordinates follows an explicit documented policy
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Integration test from job creation to notification dispatch
```

**Item 2**

```text
Emulator test proving ineligible categories and unverified workers are excluded
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Added by the 2026-11-24 top-10 verification. Three vocabularies on one field: app writes 'Requested' (Repository:672), sweep queries 'POSTED' (index.ts:6138), rules expect REQUESTED/QUOTED/ACCEPTED_FUNDED; quoting requires 'QUOTE_PENDING'. dispatchEnabled is read in 6 places and written in 0. The matching engine, runner and acceptance transaction are real and unreachable.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 1 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `GAP-026` — Integrate the commission module into the real price path

- **Status:** `IN_PROGRESS`
- **Priority:** `P1`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
functions/src/pricing.ts
```

**Item 2**

```text
functions/src/commission.ts
```

**Item 3**

```text
app/src/main/java/com/example/util/JobMoney.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
The live price path calls commission.ts, not a literal
```

**Item 2**

```text
The rate stays at 10% unless separately authorised
```

**Item 3**

```text
Each priced job records the policyVersion used
```

**Item 4**

```text
A historical job keeps its original commission terms after a rate change
```

**Item 5**

```text
Android and backend agree on the fee for the same input, proven by a shared test vector
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps the original source string; decoded items are shown here for readability.*

**Item 1**

```text
Unit test comparing pricing.ts and commission.ts output across boundary amounts
```

**Item 2**

```text
Test that a rate change does not alter a stored job
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
PARTIAL, and the part that is done is the part that was cheapest to get wrong. MEASURED BEFORE: the same half-up fee rule was written out in FOUR files (pricing.ts, feeLedger.ts, momoCollection.ts, workerDeductedQuote.ts) and a fifth, rate-parameterised copy sat in commission.ts imported by nothing. All four agreed at 10% by careful transcription, which is exactly why no test saw it: a test per copy passes trivially while the copies drift. Worse, PLATFORM_FEE_RATE = 0.1 was DECORATIVE -- it appeared in one error string and one assertion, and no computation read it, so changing 0.1 to 0.2 changed a message and not one shilling. NOW: one implementation, functions/src/platformFee.ts, in integer arithmetic with an exact-half-up path that stays correct when labor*bps leaves 2^53. All five paths call it. PLATFORM_FEE_RATE is derived from the same basis-point constant. functions/test/platformFee.test.mjs (7 tests) computes through every live entry point and compares -- verified to FAIL when one path is re-pointed at a different rate (5% -> 'workerDeductedQuote disagrees at 5'). scripts/check_platform_fee_single_source.mjs (6 selftests) refuses a sixth copy; run against the pre-fix tree it flags all four files. STILL OPEN, and this is the majority of the story: (1) no job records which policy priced it -- no feePolicyVersion on any document, so a historical job cannot be shown the rate it was charged under; (2) resolveFeePolicy is still not called by the live price path, so a rate change still needs a code edit rather than a dated policy row; (3) the rate is still 10% because nobody has approved another one; (4) Android (JobMoney.kt:16) still holds its own copy of the constant with no shared test vector; (5) the live path is still the CUSTOMER-SURCHARGE model (customer pays grandTotal = labour + materials + fee, worker receives labourTotal), while D-2026-11-19-3 records the owner's decision as WORKER-DEDUCTED (customer pays labour, fee is taken out of the worker's entitlement). Those are different products, not two implementations of one, and switching is a pricing decision with legal consequences, not a refactor. This story cannot be closed by code alone.

2026-11-24 (fee-policy stamp). TWO MORE ITEMS FROM THE OPEN LIST ARE NOW CLOSED, and I found on checking that the PRD was stale about a third.

CORRECTED FIRST: item (1) as written -- "no job records which policy priced it" -- is true only of NEW jobs. REM-099 added `computeStampedQuote` and `quoteUnderStampedPolicy`/`validateStoredQuote` already honour a stamp. What was missing is that `computeStampedQuote` had NO PRODUCTION CALLER, so the stamp was written on no document at all. The reader is done; the writer was not, which is worse than either being absent because the code reads as a working feature.

THE LIVE HAZARD, which is why this was worth doing now rather than after the pricing decision: neither `platformFeePolicyVersion` nor `platformFeeBps` was in `serverOwnedJobFieldsTouched()`, so both were client-writable ON A JOB. A version string with no matching basis points makes `quoteUnderStampedPolicy` throw, which makes `validateStoredQuote` fail, which makes `recordPlatformFee` refuse -- so the platform records NO FEE on that job. A client could produce that shape by writing two strings. Both fields are now server-owned, emulator-tested, with a control proving a legitimate job update still succeeds.

WHAT I SHIPPED: `decideFeeStamp` (pure, 10 tests) gates a stamp on the figures it describes -- refuses a rate that does not produce the stored fee, an empty version, an out-of-range rate, and a "policy row" nobody resolved. The `job_quotes` create rule validates a stamp WHEN PRESENT.

WHY THE STAMP IS NOT REQUIRED, and this is the decision worth recording: I wrote the required version first and then checked it. NOTHING in the app writes `job_quotes` to Firestore -- quotes live in Room and the customer's device never receives them, recorded at `QuoteSubmissionSheet` with a sentence shown to the worker saying so. Requiring a stamp would gate a write path no code uses and force every emulator test to fabricate one; denying legacy data would be the same "permanent deny dressed as a gate" this rules file already carries a comment about. A rule has to close the live hazard, not decorate a dead path.

A BUG IN MY OWN FIRST DRAFT, caught by writing its test: I recovered the rate by inverting the stored fee, which is ambiguous under rounding. 10% of 50 UGX is 5, and so is every rate from 900 to 1099 bps, so the scan returned 900 and REFUSED a correct 1000-bps stamp -- no small job could ever have been stamped. Replaced with forward verification, which is exact; the ambiguity is now pinned by a test that says so instead of being silently special-cased.

STILL OPEN, unchanged, and none of it is code I can write by choosing: (2) `resolveFeePolicy` is not called by the live path because there is no stored policy row to resolve -- `fee_policies` is read nowhere, and publishing one is a business decision with an approval flag, which is why `commission.ts` has `approvedForProduction`; (3) the rate is 10% because no other rate has been approved; (5) the live path is the CUSTOMER-SURCHARGE model while D-2026-11-19-3 records the owner's decision as WORKER-DEDUCTED. Those are different products with different legal consequences, and switching is a pricing decision, not a refactor. Item (4) is closed by `check_client_server_fee_parity.mjs`, which executes the Kotlin expression against the compiled server function. This story cannot be closed by code alone, and the remaining work is a decision that needs an owner.

2026-11-24 (the ledger records the rate, and the server prices a job). THE DEFECT WAS IN THE LEDGER, NOT THE RATE, and this is the thing I had wrong in my own earlier reports. Changing the constant would have moved no money. Reproduced by execution: `computeStampedQuote(100000,0,{platformFeeBps:800})` gives fee 8000 and `validateStoredQuote` ACCEPTS it -- but `buildFeeLedger` hardcoded the legacy version and dropped the rate, so `validateFeeLedger` re-derived the fee with the 10% constant and returned {"ok":false,"message":"Platform fee is not the quoted 10% of labour."} for a correctly-priced 8% job. `recordPlatformFee` turned that into `console.warn` + `return`. Net effect: the platform records NO revenue on any job not priced at exactly 10%, no alert fires, and every test stays green. An owner rate change would have silently stopped revenue rather than mispricing it, which is worse because nobody would look.

FIXED: `FeeQuote` now carries REM-099's stamp onto the entry, and `validateFeeLedger` verifies against the rate the entry RECORDS rather than the compiled constant. A non-legacy version with no rate is refused, so no writer can launder an arbitrary fee behind a missing field; bps must be a safe integer in 0..10000; pre-stamp entries keep the legacy fallback they were written under. Executed after the fix: 8% -> {fee 8000, policy owner-8pct-2027, bps 800} ok:true (previously recorded nothing); 10% and unstamped-legacy still ok:true; an 8-attack matrix (understated, overstated, version-without-rate, 20000 bps, -5 bps, 800.5 bps, payout != labour, components that do not add up) is 8/8 refused, 2/2 legitimate accepted. Mutation-checked: re-introducing the old behaviour fails 4 of the 6 new ledger tests; restoring the fix passes 21/21.

A REJECTED FEE IS NO LONGER SILENT. `recordPlatformFee` now writes a durable `admin_audit_reconciliation` marker (kind PLATFORM_FEE_REJECTED, with the intended entry, the failure and status PENDING) on the validation-failure branch, mirroring the existing write-failure path. That collection is `allow write: if false`, so a client can neither forge nor clear the marker.

THE SERVER PRICES NOW, WHICH IT DID NOT BEFORE. Nothing in `functions/src` computed a price: `computeQuote` and `computeStampedQuote` had zero production callers and `index.ts` only called `validateStoredQuote` on a stored document. The Android client (`JobMoney.kt`, the `/10` expression at lines 61 and 114) was the pricing authority and the backend validated the result afterwards. `priceJobQuote` now derives the fee server-side from the policy, IGNORES any caller-supplied `platformFee`, and refuses non-number amounts before coercion (`Number("1000")` is 1000, so coercing first would have made the contract a suggestion). It is a first step, not the whole of AC1: the client still computes its own preview and nothing yet writes this callable's stamp onto a job document, so `resolveFeePolicy` is still not on the live path.

A SECOND STAMP DOOR, FOUND BY ASKING WHERE A FORGED STAMP COULD COME FROM. `serverOwnedJobFieldsTouched()` diffs `request.resource.data` against `resource.data` -- and on CREATE there is no `resource.data`, so the helper does not apply and the jobs create branch checked neither stamp field. A client could create a job carrying `platformFeeBps: 0`, which `stampedFeePolicy` would then trust into a zero-fee quote. Fixed in the create rule: absent stays allowed (correct -- a job is created REQUESTED, before a quote exists, and the shipped client sends neither field); present must be the one policy this build can honour. NOT EXECUTED IN THIS SANDBOX: the rules test needs the Firestore emulator, whose jar cannot be fetched here. It HAS since executed on CI -- run 49137599712, head 924a87d7, 11/11 checks pass and "Firestore rules tests (emulator)" is one of them -- so the create-door forged-stamp refusal is emulator-proven, not merely reviewed. Android compiled and the release build passed with no Kotlin changed: that shows an intact build, NOT client agreement with the new callable, because the client still does not call priceJobQuote.

STILL OPEN, and still not code I can write by choosing: AC1 is only partly met (server can price; the live client path still prices first and the stamp is not yet persisted from the callable); (2) `resolveFeePolicy` remains off the live path because no stored, approved policy row exists; (3) the rate is 10% because no other rate is approved; (5) the live path is a CUSTOMER SURCHARGE while D-2026-11-19-3 records WORKER-DEDUCTED, and `requirement_file.md` PAY-005 specifies 5% worker + 5% platform as two distinct charges -- three different models, and `commission.ts` records one composite rate so it cannot express PAY-005 at all. Choosing between them is a pricing and legal decision. I did not make it, and the rate is unchanged.

2026-11-24 (D-2026-11-24-48): THE CONFLICT RECORDED ABOVE IS RESOLVED. The three models were the live customer surcharge, D-2026-11-19-3's worker-deducted direction, and PAY-005's two distinct 5% charges. The owner chose PAY-005. The implementation is in: priceJobQuote prices on the server with no rate taken from the caller, momoCollection collects labour + materials only, escrowRelease pays net of both deductions, and feeLedger records the two streams separately. AC1 is now substantially met -- a real server price exists and is covered by tests -- but NOT closed, because the Android client still computes its own fee for display and does not call the callable, so the client is still the first number the resident sees. AC2 (rate stays 10% unless authorised) is moot: the rate is 10% BY POLICY now, not by a missing policy row. AC3 (legacy job keeps its original rate) is met for the ledger, which validates legacy surcharge entries under their own identity and reports them unsplit. AC5 (Android/backend share a test vector) is partly met: check_client_server_fee_parity executes the Kotlin fee expression against the compiled server, but the new worker breakdown was verified only by a JavaScript mirror of the Kotlin, because Gradle cannot run here.

2026-12-14 (Android now reaches the server price). The remaining half of this story was that the client computed its own fee and never called `priceJobQuote` -- it had zero call sites. The callable is now reachable from the app: `CallableContracts` registers it (labour + materials only; the contract refuses a payload carrying a rate), `FirebaseService.priceJobQuote` invokes it, and `ServerPricing` parses the response with a self-consistency check before anything is displayed. A response that is missing a field, carries a fraction, or does not add up is REFUSED rather than falling back to a local calculation, which is the behaviour the approved policy replaced. `check_contracts_are_called` passes because the call site is real, not because it was exempted.

VERIFIED BY EXECUTION, not by reading: `ServerPricing.kt` compiles standalone under kotlin-compiler, and 20 assertions run against the compiled class -- the owner's 100,000 worked example, materials excluded from the fee base, an inconsistent breakdown refused, a non-zero customer fee refused, every missing field refused, and a fractional amount refused. That last one caught a real defect in my first draft: `Double.toLong()` truncates silently, so 90,000.5 became 90,000 and passed the consistency check. The parser now rejects a non-integer BEFORE conversion.

STILL OPEN, and it is why this stays IN_PROGRESS rather than DONE: (1) the ACCEPTANCE path still prices locally -- `respondToQuote` uses `JobMoney.fromAcceptedQuote` and never awaits the callable, so the figure written to the job at acceptance is still client-computed. Routing that through the server requires making the callable awaitable inside the accept transaction and injecting a fake in the 13 existing repository tests; that is a dated change, not a missing idea. (2) `assembleDebug` still has no passing evidence -- CI is billing-blocked and this sandbox has no Android SDK, no Gradle and no reachable Maven, so the Kotlin is compiled by kotlin-compiler against stubs and never by AGP.

SUPERSEDED 2026-11-24 by the first CI run that actually executed (repo made public; private-repo Actions were blocked on billing). BOTH remaining excuses in the paragraph above are now closed and must not be repeated. (1) Acceptance NO LONGER prices locally: `respondToQuote` awaits `priceSource.price`, writes the server's `customerTotal`/`laborAmount`/`materialsSubtotal`, and returns `PriceUnavailable` on refusal with no `JobMoney` fallback; the nullability of the operands was itself a compile error CI caught and `3803c39` fixed. (2) `assembleDebug` HAS passing evidence: Android build run 49237028129 passed `Compile debug Kotlin`, `Assemble debug APK (resource linking, manifest merge, dexing)`, `Run JVM unit tests`, `Android Lint`, `Gate on lint errors` and `Unit-test coverage (JaCoCo)`; Release build passed with R8. CI 8/8 on run 49237033933. What REMAINS and is why this stays IN_PROGRESS rather than DONE: the payment-prep snapshot consistency check and its tests are implemented and pass locally (2387/2387) but the reservation-transaction pinning is exercised only by the emulator handler suite, not by a test of its own; and no instrumented/device test exists, so acceptance behaviour on a handset is unproven. No real MoMo collection or payout has ever executed. [VERIFIED 2026-11-24, this round] The reservation transaction now has DEDICATED tests: `functions/test/collectionReservation.test.mjs`, 8 tests driving the REAL `reserveCollectionTransaction` against the optimistic-concurrency double instead of running only under the emulator. Covered: consistent reservation records the committed amount; a snapshot RE-STAMPED between validation and commit is refused; a worker net lowered between validation and commit is refused; a job that loses its snapshot is refused; duplicate reservation cannot create a second money record; a prior transaction blocks a new attempt when no marker exists; a malformed marker demands reconciliation; an ineligible job (not owner / already funded / wrong status) creates no record. SABOTAGE-VERIFIED, because the first two attempts at these tests were worthless and I checked rather than assumed: with a labour line present, changing customerTotalUgx also breaks the labour+materials guard, so validation alone refused and the pinned list was never exercised -- those tests passed with the pinning removed. The isolating case has every amount identical and only `pricingSnapshotVersion` changed, which no amount guard can see. Removing the three snapshot fields from `pinnedFields` turns exactly 2 of 8 red; restored, 8/8 pass. Backend 2387 -> 2395, coverage 97.00 %. STILL NOT DONE, and it is why this stays IN_PROGRESS: (a) no instrumented/device test exists -- `app/src/androidTest` still holds only the generated template, so the Android acceptance path is unproven on a handset; (b) no real MoMo collection has ever executed against MTN; (c) the fee-model decision below is unchanged. [VERIFIED 2026-11-24, FEE POLICY ROUND] The approved policy (D-2026-11-24-48: 5% worker commission + 5% maintenance on LABOUR, customer pays labour + materials only) is authoritative across the lifecycle, and the paths that contradicted it are fixed. THE HEADLINE DEFECT WAS NOT IN THE FEE MATHS: `getMyEarningsStatement` read `jobs.platformCommission`, which NOTHING in this repository has ever written, and `jobs.grandTotal`, which a job priced under the approved policy does not have (the snapshot writes `customerTotalUgx`). Measured before the fix: a worker paid 90,000 on a 100,000 job was told they had earned 100,000 with zero commission deducted. The mapping is now the pure, tested `statementJobFields`, and the statement reports `commissionComponent`/`maintenanceComponent` separately as the policy requires. ALSO FIXED: four DEAD imports of the retired surcharge module in `index.ts` (`computeStampedQuote`, `validateStoredQuote`, `LEGACY_PLATFORM_FEE_BPS`, `LEGACY_PLATFORM_FEE_POLICY_VERSION` -- none called, and `validateStoredQuote` checks the WRONG identity); the doc comment above `priceJobQuote` describing the retired surcharge model directly above worker-deduction code; and `pricing.ts` (the surcharge model) is now recorded as RETIRED in both reachability guards, with `check_platform_fee_single_source` refusing any live import of it. TEST EVIDENCE: `functions/test/workerFeeLifecycle.test.mjs`, 27 tests walking one job through quote -> snapshot -> collection -> release -> ledger -> statement and asserting the stages agree; plus every scenario the brief named (100k labour, 100k+50k materials, zero labour, zero materials, small rounding, large amounts, overflow, duplicates, policy-version preservation, no client fee authority, separately identifiable components, ledger/reconciliation agreement). SABOTAGE-VERIFIED: fee base includes materials -> 4 red; customer charged the fee -> load-time throw; worker paid gross -> load-time throw; commission takes the odd shilling -> 1 red; statement reads the old fields -> 4 red. Backend 2395 -> 2424, coverage 97.23%. CI 8/8 and Android 2/2 green at da0a6e2. STILL NOT DONE, and why this stays IN_PROGRESS: (a) no instrumented/device test exists -- `app/src/androidTest` holds only the generated template, so the Android acceptance path is unproven on a handset; (b) no real MoMo collection or payout has ever run against MTN, so every payment claim here is code-verified and provider-UNVERIFIED; (c) refund treatment of the worker deduction remains UNDECIDED by the owner (D-2026-11-24-48 leaves partial refunds open; see docs/payments/REFUND_FEE_TREATMENT.md) -- no clawback was implemented, and a test asserts no refund path books or reverses platform revenue; (d) `commission.ts` is still unwired, now for a narrower reason: it cannot express two separately identifiable 5% charges.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
PARTIAL, and the part that is done is the part that was cheapest to get wrong. MEASURED BEFORE: the same half-up fee rule was written out in FOUR files (pricing.ts, feeLedger.ts, momoCollection.ts, workerDeductedQuote.ts) and a fifth, rate-parameterised copy sat in commission.ts imported by nothing. All four agreed at 10% by careful transcription, which is exactly why no test saw it: a test per copy passes trivially while the copies drift. Worse, PLATFORM_FEE_RATE = 0.1 was DECORATIVE -- it appeared in one error string and one assertion, and no computation read it, so changing 0.1 to 0.2 changed a message and not one shilling. NOW: one implementation, functions/src/platformFee.ts, in integer arithmetic with an exact-half-up path that stays correct when labor*bps leaves 2^53. All five paths call it. PLATFORM_FEE_RATE is derived from the same basis-point constant. functions/test/platformFee.test.mjs (7 tests) computes through every live entry point and compares -- verified to FAIL when one path is re-pointed at a different rate (5% -> 'workerDeductedQuote disagrees at 5'). scripts/check_platform_fee_single_source.mjs (6 selftests) refuses a sixth copy; run against the pre-fix tree it flags all four files. STILL OPEN, and this is the majority of the story: (1) no job records which policy priced it -- no feePolicyVersion on any document, so a historical job cannot be shown the rate it was charged under; (2) resolveFeePolicy is still not called by the live price path, so a rate change still needs a code edit rather than a dated policy row; (3) the rate is still 10% because nobody has approved another one; (4) Android (JobMoney.kt:16) still holds its own copy of the constant with no shared test vector; (5) the live path is still the CUSTOMER-SURCHARGE model (customer pays grandTotal = labour + materials + fee, worker receives labourTotal), while D-2026-11-19-3 records the owner's decision as WORKER-DEDUCTED (customer pays labour, fee is taken out of the worker's entitlement). Those are different products, not two implementations of one, and switching is a pricing decision with legal consequences, not a refactor. This story cannot be closed by code alone.

2026-11-24 (fee-policy stamp). TWO MORE ITEMS FROM THE OPEN LIST ARE NOW CLOSED, and I found on checking that the PRD was stale about a third.

CORRECTED FIRST: item (1) as written -- "no job records which policy priced it" -- is true only of NEW jobs. REM-099 added `computeStampedQuote` and `quoteUnderStampedPolicy`/`validateStoredQuote` already honour a stamp. What was missing is that `computeStampedQuote` had NO PRODUCTION CALLER, so the stamp was written on no document at all. The reader is done; the writer was not, which is worse than either being absent because the code reads as a working feature.

THE LIVE HAZARD, which is why this was worth doing now rather than after the pricing decision: neither `platformFeePolicyVersion` nor `platformFeeBps` was in `serverOwnedJobFieldsTouched()`, so both were client-writable ON A JOB. A version string with no matching basis points makes `quoteUnderStampedPolicy` throw, which makes `validateStoredQuote` fail, which makes `recordPlatformFee` refuse -- so the platform records NO FEE on that job. A client could produce that shape by writing two strings. Both fields are now server-owned, emulator-tested, with a control proving a legitimate job update still succeeds.

WHAT I SHIPPED: `decideFeeStamp` (pure, 10 tests) gates a stamp on the figures it describes -- refuses a rate that does not produce the stored fee, an empty version, an out-of-range rate, and a "policy row" nobody resolved. The `job_quotes` create rule validates a stamp WHEN PRESENT.

WHY THE STAMP IS NOT REQUIRED, and this is the decision worth recording: I wrote the required version first and then checked it. NOTHING in the app writes `job_quotes` to Firestore -- quotes live in Room and the customer's device never receives them, recorded at `QuoteSubmissionSheet` with a sentence shown to the worker saying so. Requiring a stamp would gate a write path no code uses and force every emulator test to fabricate one; denying legacy data would be the same "permanent deny dressed as a gate" this rules file already carries a comment about. A rule has to close the live hazard, not decorate a dead path.

A BUG IN MY OWN FIRST DRAFT, caught by writing its test: I recovered the rate by inverting the stored fee, which is ambiguous under rounding. 10% of 50 UGX is 5, and so is every rate from 900 to 1099 bps, so the scan returned 900 and REFUSED a correct 1000-bps stamp -- no small job could ever have been stamped. Replaced with forward verification, which is exact; the ambiguity is now pinned by a test that says so instead of being silently special-cased.

STILL OPEN, unchanged, and none of it is code I can write by choosing: (2) `resolveFeePolicy` is not called by the live path because there is no stored policy row to resolve -- `fee_policies` is read nowhere, and publishing one is a business decision with an approval flag, which is why `commission.ts` has `approvedForProduction`; (3) the rate is 10% because no other rate has been approved; (5) the live path is the CUSTOMER-SURCHARGE model while D-2026-11-19-3 records the owner's decision as WORKER-DEDUCTED. Those are different products with different legal consequences, and switching is a pricing decision, not a refactor. Item (4) is closed by `check_client_server_fee_parity.mjs`, which executes the Kotlin expression against the compiled server function. This story cannot be closed by code alone, and the remaining work is a decision that needs an owner.

2026-11-24 (the ledger records the rate, and the server prices a job). THE DEFECT WAS IN THE LEDGER, NOT THE RATE, and this is the thing I had wrong in my own earlier reports. Changing the constant would have moved no money. Reproduced by execution: `computeStampedQuote(100000,0,{platformFeeBps:800})` gives fee 8000 and `validateStoredQuote` ACCEPTS it -- but `buildFeeLedger` hardcoded the legacy version and dropped the rate, so `validateFeeLedger` re-derived the fee with the 10% constant and returned {"ok":false,"message":"Platform fee is not the quoted 10% of labour."} for a correctly-priced 8% job. `recordPlatformFee` turned that into `console.warn` + `return`. Net effect: the platform records NO revenue on any job not priced at exactly 10%, no alert fires, and every test stays green. An owner rate change would have silently stopped revenue rather than mispricing it, which is worse because nobody would look.

FIXED: `FeeQuote` now carries REM-099's stamp onto the entry, and `validateFeeLedger` verifies against the rate the entry RECORDS rather than the compiled constant. A non-legacy version with no rate is refused, so no writer can launder an arbitrary fee behind a missing field; bps must be a safe integer in 0..10000; pre-stamp entries keep the legacy fallback they were written under. Executed after the fix: 8% -> {fee 8000, policy owner-8pct-2027, bps 800} ok:true (previously recorded nothing); 10% and unstamped-legacy still ok:true; an 8-attack matrix (understated, overstated, version-without-rate, 20000 bps, -5 bps, 800.5 bps, payout != labour, components that do not add up) is 8/8 refused, 2/2 legitimate accepted. Mutation-checked: re-introducing the old behaviour fails 4 of the 6 new ledger tests; restoring the fix passes 21/21.

A REJECTED FEE IS NO LONGER SILENT. `recordPlatformFee` now writes a durable `admin_audit_reconciliation` marker (kind PLATFORM_FEE_REJECTED, with the intended entry, the failure and status PENDING) on the validation-failure branch, mirroring the existing write-failure path. That collection is `allow write: if false`, so a client can neither forge nor clear the marker.

THE SERVER PRICES NOW, WHICH IT DID NOT BEFORE. Nothing in `functions/src` computed a price: `computeQuote` and `computeStampedQuote` had zero production callers and `index.ts` only called `validateStoredQuote` on a stored document. The Android client (`JobMoney.kt`, the `/10` expression at lines 61 and 114) was the pricing authority and the backend validated the result afterwards. `priceJobQuote` now derives the fee server-side from the policy, IGNORES any caller-supplied `platformFee`, and refuses non-number amounts before coercion (`Number("1000")` is 1000, so coercing first would have made the contract a suggestion). It is a first step, not the whole of AC1: the client still computes its own preview and nothing yet writes this callable's stamp onto a job document, so `resolveFeePolicy` is still not on the live path.

A SECOND STAMP DOOR, FOUND BY ASKING WHERE A FORGED STAMP COULD COME FROM. `serverOwnedJobFieldsTouched()` diffs `request.resource.data` against `resource.data` -- and on CREATE there is no `resource.data`, so the helper does not apply and the jobs create branch checked neither stamp field. A client could create a job carrying `platformFeeBps: 0`, which `stampedFeePolicy` would then trust into a zero-fee quote. Fixed in the create rule: absent stays allowed (correct -- a job is created REQUESTED, before a quote exists, and the shipped client sends neither field); present must be the one policy this build can honour. NOT EXECUTED IN THIS SANDBOX: the rules test needs the Firestore emulator, whose jar cannot be fetched here. It HAS since executed on CI -- run 49137599712, head 924a87d7, 11/11 checks pass and "Firestore rules tests (emulator)" is one of them -- so the create-door forged-stamp refusal is emulator-proven, not merely reviewed. Android compiled and the release build passed with no Kotlin changed: that shows an intact build, NOT client agreement with the new callable, because the client still does not call priceJobQuote.

STILL OPEN, and still not code I can write by choosing: AC1 is only partly met (server can price; the live client path still prices first and the stamp is not yet persisted from the callable); (2) `resolveFeePolicy` remains off the live path because no stored, approved policy row exists; (3) the rate is 10% because no other rate is approved; (5) the live path is a CUSTOMER SURCHARGE while D-2026-11-19-3 records WORKER-DEDUCTED, and `requirement_file.md` PAY-005 specifies 5% worker + 5% platform as two distinct charges -- three different models, and `commission.ts` records one composite rate so it cannot express PAY-005 at all. Choosing between them is a pricing and legal decision. I did not make it, and the rate is unchanged.

2026-11-24 (D-2026-11-24-48): THE CONFLICT RECORDED ABOVE IS RESOLVED. The three models were the live customer surcharge, D-2026-11-19-3's worker-deducted direction, and PAY-005's two distinct 5% charges. The owner chose PAY-005. The implementation is in: priceJobQuote prices on the server with no rate taken from the caller, momoCollection collects labour + materials only, escrowRelease pays net of both deductions, and feeLedger records the two streams separately. AC1 is now substantially met -- a real server price exists and is covered by tests -- but NOT closed, because the Android client still computes its own fee for display and does not call the callable, so the client is still the first number the resident sees. AC2 (rate stays 10% unless authorised) is moot: the rate is 10% BY POLICY now, not by a missing policy row. AC3 (legacy job keeps its original rate) is met for the ledger, which validates legacy surcharge entries under their own identity and reports them unsplit. AC5 (Android/backend share a test vector) is partly met: check_client_server_fee_parity executes the Kotlin fee expression against the compiled server, but the new worker breakdown was verified only by a JavaScript mirror of the Kotlin, because Gradle cannot run here.

2026-12-14 (Android now reaches the server price). The remaining half of this story was that the client computed its own fee and never called `priceJobQuote` -- it had zero call sites. The callable is now reachable from the app: `CallableContracts` registers it (labour + materials only; the contract refuses a payload carrying a rate), `FirebaseService.priceJobQuote` invokes it, and `ServerPricing` parses the response with a self-consistency check before anything is displayed. A response that is missing a field, carries a fraction, or does not add up is REFUSED rather than falling back to a local calculation, which is the behaviour the approved policy replaced. `check_contracts_are_called` passes because the call site is real, not because it was exempted.

VERIFIED BY EXECUTION, not by reading: `ServerPricing.kt` compiles standalone under kotlin-compiler, and 20 assertions run against the compiled class -- the owner's 100,000 worked example, materials excluded from the fee base, an inconsistent breakdown refused, a non-zero customer fee refused, every missing field refused, and a fractional amount refused. That last one caught a real defect in my first draft: `Double.toLong()` truncates silently, so 90,000.5 became 90,000 and passed the consistency check. The parser now rejects a non-integer BEFORE conversion.

STILL OPEN, and it is why this stays IN_PROGRESS rather than DONE: (1) the ACCEPTANCE path still prices locally -- `respondToQuote` uses `JobMoney.fromAcceptedQuote` and never awaits the callable, so the figure written to the job at acceptance is still client-computed. Routing that through the server requires making the callable awaitable inside the accept transaction and injecting a fake in the 13 existing repository tests; that is a dated change, not a missing idea. (2) `assembleDebug` still has no passing evidence -- CI is billing-blocked and this sandbox has no Android SDK, no Gradle and no reachable Maven, so the Kotlin is compiled by kotlin-compiler against stubs and never by AGP.

SUPERSEDED 2026-11-24 by the first CI run that actually executed (repo made public; private-repo Actions were blocked on billing). BOTH remaining excuses in the paragraph above are now closed and must not be repeated. (1) Acceptance NO LONGER prices locally: `respondToQuote` awaits `priceSource.price`, writes the server's `customerTotal`/`laborAmount`/`materialsSubtotal`, and returns `PriceUnavailable` on refusal with no `JobMoney` fallback; the nullability of the operands was itself a compile error CI caught and `3803c39` fixed. (2) `assembleDebug` HAS passing evidence: Android build run 49237028129 passed `Compile debug Kotlin`, `Assemble debug APK (resource linking, manifest merge, dexing)`, `Run JVM unit tests`, `Android Lint`, `Gate on lint errors` and `Unit-test coverage (JaCoCo)`; Release build passed with R8. CI 8/8 on run 49237033933. What REMAINS and is why this stays IN_PROGRESS rather than DONE: the payment-prep snapshot consistency check and its tests are implemented and pass locally (2387/2387) but the reservation-transaction pinning is exercised only by the emulator handler suite, not by a test of its own; and no instrumented/device test exists, so acceptance behaviour on a handset is unproven. No real MoMo collection or payout has ever executed. [VERIFIED 2026-11-24, this round] The reservation transaction now has DEDICATED tests: `functions/test/collectionReservation.test.mjs`, 8 tests driving the REAL `reserveCollectionTransaction` against the optimistic-concurrency double instead of running only under the emulator. Covered: consistent reservation records the committed amount; a snapshot RE-STAMPED between validation and commit is refused; a worker net lowered between validation and commit is refused; a job that loses its snapshot is refused; duplicate reservation cannot create a second money record; a prior transaction blocks a new attempt when no marker exists; a malformed marker demands reconciliation; an ineligible job (not owner / already funded / wrong status) creates no record. SABOTAGE-VERIFIED, because the first two attempts at these tests were worthless and I checked rather than assumed: with a labour line present, changing customerTotalUgx also breaks the labour+materials guard, so validation alone refused and the pinned list was never exercised -- those tests passed with the pinning removed. The isolating case has every amount identical and only `pricingSnapshotVersion` changed, which no amount guard can see. Removing the three snapshot fields from `pinnedFields` turns exactly 2 of 8 red; restored, 8/8 pass. Backend 2387 -> 2395, coverage 97.00 %. STILL NOT DONE, and it is why this stays IN_PROGRESS: (a) no instrumented/device test exists -- `app/src/androidTest` still holds only the generated template, so the Android acceptance path is unproven on a handset; (b) no real MoMo collection has ever executed against MTN; (c) the fee-model decision below is unchanged. [VERIFIED 2026-11-24, FEE POLICY ROUND] The approved policy (D-2026-11-24-48: 5% worker commission + 5% maintenance on LABOUR, customer pays labour + materials only) is authoritative across the lifecycle, and the paths that contradicted it are fixed. THE HEADLINE DEFECT WAS NOT IN THE FEE MATHS: `getMyEarningsStatement` read `jobs.platformCommission`, which NOTHING in this repository has ever written, and `jobs.grandTotal`, which a job priced under the approved policy does not have (the snapshot writes `customerTotalUgx`). Measured before the fix: a worker paid 90,000 on a 100,000 job was told they had earned 100,000 with zero commission deducted. The mapping is now the pure, tested `statementJobFields`, and the statement reports `commissionComponent`/`maintenanceComponent` separately as the policy requires. ALSO FIXED: four DEAD imports of the retired surcharge module in `index.ts` (`computeStampedQuote`, `validateStoredQuote`, `LEGACY_PLATFORM_FEE_BPS`, `LEGACY_PLATFORM_FEE_POLICY_VERSION` -- none called, and `validateStoredQuote` checks the WRONG identity); the doc comment above `priceJobQuote` describing the retired surcharge model directly above worker-deduction code; and `pricing.ts` (the surcharge model) is now recorded as RETIRED in both reachability guards, with `check_platform_fee_single_source` refusing any live import of it. TEST EVIDENCE: `functions/test/workerFeeLifecycle.test.mjs`, 27 tests walking one job through quote -> snapshot -> collection -> release -> ledger -> statement and asserting the stages agree; plus every scenario the brief named (100k labour, 100k+50k materials, zero labour, zero materials, small rounding, large amounts, overflow, duplicates, policy-version preservation, no client fee authority, separately identifiable components, ledger/reconciliation agreement). SABOTAGE-VERIFIED: fee base includes materials -> 4 red; customer charged the fee -> load-time throw; worker paid gross -> load-time throw; commission takes the odd shilling -> 1 red; statement reads the old fields -> 4 red. Backend 2395 -> 2424, coverage 97.23%. CI 8/8 and Android 2/2 green at da0a6e2. STILL NOT DONE, and why this stays IN_PROGRESS: (a) no instrumented/device test exists -- `app/src/androidTest` holds only the generated template, so the Android acceptance path is unproven on a handset; (b) no real MoMo collection or payout has ever run against MTN, so every payment claim here is code-verified and provider-UNVERIFIED; (c) refund treatment of the worker deduction remains UNDECIDED by the owner (D-2026-11-24-48 leaves partial refunds open; see docs/payments/REFUND_FEE_TREATMENT.md) -- no clawback was implemented, and a test asserts no refund path books or reverses platform revenue; (d) `commission.ts` is still unwired, now for a narrower reason: it cannot express two separately identifiable 5% charges.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `REM-082` — The operator desk cannot see an SOS raised on someone else's phone

- **Status:** `IN_PROGRESS`
- **Priority:** `CRITICAL`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `REM-081` — `DONE` — The emergency queue disclosed live GPS with no read record

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
The desk merges server incidents with Room rows rather than replacing one with the other
```

**Item 2**

```text
getSosQueue is a registered callable contract
```

**Item 3**

```text
A purpose reference is supplied by the desk
```

**Item 4**

```text
Android unit tests cover the merge and the purpose
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
2026-12-26 hosted GitHub Actions run 51943458212 PASS: Kotlin compile, debug APK assembly, JVM unit tests and Android Lint. Checked-in SosIncidentQueueTest and SosAdminQueueTest cover the server/Room merge, purpose forwarding and server-only desk path. No physical-device, Compose-rendering or cross-device refresh verification; keep IN_PROGRESS.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
A test proving a server-only incident reaches the desk
```

- **verification_note:**

```text
Pre-hosted-CI evidence: the Android contract and getSosQueue wrapper are registered, the desk supplies operator_sos_queue_refresh, and the repository merges decoded server rows with Room. Tests cover a server-only incident reaching the desk and purpose forwarding; static contract, Kotlin file-shape, UI-copy and audit-number guards pass. At that time Android tests had not run locally because no JDK was available; no production deployment or mutation occurred.

2026-12-26 hosted CI: GitHub Actions run 51943458212 completed successfully. Its Compile and unit tests job compiled Kotlin, assembled the debug APK, ran the JVM unit-test task and Android Lint. The checked-in SosIncidentQueueTest and SosAdminQueueTest cover merge behavior, purpose forwarding and a server-only incident reaching the repository desk path. No physical-device, Compose-rendering or cross-device desk-refresh verification was performed; keep IN_PROGRESS pending that evidence. No deployment or production mutation occurred.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `status_reason`

```text
Android unit tests cannot be compiled or executed in this environment because no JDK is available; keep the story IN_PROGRESS until the Android tests run successfully.
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-124` — The job machine has no PAUSED state, so a resident who needs to stop for a day must cancel

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
PAUSED is in both the Firestore and Kotlin vocabularies and `check_job_transition_parity` covers the new edges.
```

**Item 2**

```text
Only the job owner may pause, and only from a pre-work status.
```

**Item 3**

```text
A paused job is excluded from dispatch and from settlement, and the worker is told plainly rather than left waiting.
```

**Item 4**

```text
Resuming restores the previous state rather than inventing one, and the reason is written to immutable job history.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. `check_job_transition_parity.mjs` reports 13 states / 28 edges; no PAUSED in either vocabulary.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-125` — A worker cannot record unavailability, so dispatch keeps offering work they cannot take

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A worker can mark unavailability for a window, and it survives an app restart.
```

**Item 2**

```text
Dispatch excludes an unavailable worker before scoring, not by lowering their rank.
```

**Item 3**

```text
Marking unavailability writes no decline and does not move the acceptance rate.
```

**Item 4**

```text
The window has an end and does not silently become permanent.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Local 2026-12-26 Functions build/lint/full Node suite PASS (2,983/2,983). Hosted GitHub Actions runs 51943458131 (backend build/test, Firestore handler emulator and rules emulator) and 51943458212 (Android Kotlin compile/JVM unit tests/Android Lint and release R8/shrink) PASS. Checked-in tests cover bounded server pause, location erasure, unchanged decline/statistics, concurrent publish, expiry/fresh publish, server-owned rules fields, Android persistence across SessionManager recreation, callable contract and finite-pause logic. No physical-device test of worker controls, startup reconciliation or expiry-to-fresh-fix publishing; keep VERIFICATION_PENDING, not DONE.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
2026-11-24: REM-125 remains IN_PROGRESS, not DONE; the evidence date was corrected while preserving the status. Executed: `npm --prefix functions run build`, `npm --prefix functions run lint`, `npm --prefix functions run test:fresh`, `npm --prefix functions test` (2,983/2,983), and the 75-test targeted matching command (75/75). `matchingAvailability.test.mjs` covers bounded duration, server-derived finite window, expiry boundary and fresh-publish validation; `matchingEligibility.test.mjs` covers pre-score exclusion, expiry and fail-closed malformed markers; `acceptanceEligibility.test.mjs` and `dispatchContactEligibility.test.mjs` cover current acceptance/contact rechecks. `handlers.emulator.mjs` includes pause persistence, location erasure, unchanged acceptance/decline statistics, concurrent pause/publish serialization, and expiry followed by fresh publish, but was NOT RUN because no Firestore emulator is listening. `firestore.rules.test.mjs` and Android persistence/callable/expiry tests are written but NOT RUN. Source inspection traces startup reconciliation and the publisher's timed wake/fresh publish; no Android build, JVM test or device runtime evidence exists because the known JDK/JBR/SDK paths are absent. Do not promote until those integration checks pass.

2026-12-26 verification: `npm --prefix functions run build` PASS; `npm --prefix functions run lint` PASS; `npm --prefix functions test` PASS (2,983/2,983). This local rerun does not execute Firestore rules/handler emulator tests or Android compile/JVM/UI/device tests; Java/JDK, Android SDK, Firebase CLI and emulator are unavailable. Keep IN_PROGRESS.

2026-12-26 hosted CI after the local audit: GitHub Actions run 51943458131 completed successfully, including Backend build and tests, Backend handler tests (Firestore emulator), and Firestore rules tests (emulator). Run 51943458212 completed successfully; Compile and unit tests ran Kotlin compilation, debug APK assembly, JVM unit tests and Android Lint, and Release build (R8 + shrink) passed. Relevant checked-in coverage includes `functions/test/handlers.emulator.mjs` pause persistence, location erasure, unchanged acceptance/decline statistics, concurrent pause/publish serialization and expiry followed by fresh publish; `rules-test/firestore.rules.test.mjs` server-owned availability fields; and Android `WorkerOnlinePersistenceTest`, `CallableContractTest` and `AvailabilityPublishingTest`. These are hosted emulator/JVM results, not a physical-device test of worker controls, process-start reconciliation or expiry-to-fresh-fix publishing. Update status to VERIFICATION_PENDING, not DONE, pending that device/runtime evidence; no production deployment, live-money activation or marketplace activation occurred.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-126` — A suspended person can sign up again on the same number and reach the platform

- **Status:** `NOT_STARTED`
- **Priority:** `HIGH`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Re-registration on a number tied to a suspended account is refused or held for review.
```

**Item 2**

```text
The refusal does not disclose which account or what the suspension was for.
```

**Item 3**

```text
A recycled number (a real person inheriting a resold phone) has an appeal path, not a permanent lockout.
```

**Item 4**

```text
The check runs server-side; a client bypass must not defeat it.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. Suspension is enforced against `users/{uid}`; no collection is keyed on the phone number.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-127` — Reviews run worker-to-resident only, so a resident's behaviour is unrated

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A resident can be reviewed by a worker who completed a job for them, on the same eligibility rules (completed job, once per job).
```

**Item 2**

```text
The two directions are kept separate in the data; a blended score is not introduced without a stated decision.
```

**Item 3**

```text
Moderation applies identically to both directions.
```

**Item 4**

```text
A resident with no reviews is shown as having none, never as an average of zero.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. Review eligibility and writes are keyed on the worker side; no resident-review path exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-128` — A message inside a job cannot be reported, so harassment in chat has no route to a moderator

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A participant can report a specific message, and the report references the message id rather than a retelling.
```

**Item 2**

```text
The reported message is preserved for moderation even if a party later deletes the conversation.
```

**Item 3**

```text
The reporter is not required to describe what the message says.
```

**Item 4**

```text
The report carries an audit row and reaches the moderation queue, not the safety-incident queue.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
node --test functions/test/reports.test.mjs 23/23 (7 new REM-128 tests, 4 pinning the ACCESS decision); functions/test/accountDeletion.test.mjs 18/18 (3 new). Backend 2275/2275. Three mutations verified (participant check, subject source, moderation hold).
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
IMPLEMENTED 2026-11-24 (backend). `fileReport` now accepts an optional `message: {jobId, messageId}`. The message is read from Firestore and the report stores what the DOCUMENT says, never what the caller says it says.

AC1 (a participant can report a specific message, referencing the id): `ReportRecord.messageRef` carries `{jobId, messageId, senderId, text, sentAt}`. Path is `jobs/{jobId}/messages/{messageId}` (confirmed against firestore.rules and the client's listener).

AC2 (the message is preserved for moderation even if a party later deletes the conversation): now CLOSED, and it took two separate mechanisms because there were two separate ways to lose the message.
  (a) A PARTY cannot delete it: `jobs/{jobId}/messages` is `allow delete: if false` in firestore.rules. Chat is an audit trail, deliberately append-only.
  (b) ACCOUNT DELETION could, and did. Two purge sites delete messages -- the wholesale loop over jobs the account POSTED (which removes both parties' messages, correctly, since it is their conversation) and the scoped `messagesToPurge` loop over jobs it WORKED. Only the second honoured anything, and it honoured nothing before this change: the wholesale loop deleted straight through any hold. Both now skip a message that is the evidence of an open report (`REPORT_STATUS.open` or `TRIAGING`), and the report independently stores a text snapshot, so the record survives even if a message is later purged for another reason. A failure to READ the reports queue counts the purge as pending rather than silently becoming 'nothing is held'.
  Held is not silent: `messagesHeldForModeration` names every kept message so the deletion notice can say what was retained and why, in the same shape as the payment and KYC holds. A silent exception would be indistinguishable from a bug.
  Verified: 3 new tests (held survives; held ids are named; purged and held are disjoint and together cover every own message). Mutation: dropping the `!held.has(...)` filter fails 2 of them.

AC3 (the reporter is not required to describe what the message says): the usual >=10-character `details` floor is waived when a message is attached, because that floor exists so an operator has something to act on and the message is better evidence than a retelling. Requiring it would make a harassment victim reproduce the harassment as the price of reporting it. A short note is still kept if given. Covered by a test that asserts the floor still applies WITHOUT a message.

AC4 (an audit row, in the moderation queue not the safety queue): the report goes to `reports` -- the moderation queue -- and never to `safety_incidents`, verified by reading the write. `firestore.rules` makes `reports` `allow write: if false` (Admin SDK only) and readable by the reporter or an admin, so the report row IS the audit row: attributed to `reportedBy`, timestamped, and not client-writable. `fileReport` deliberately does not write `admin_audit`: it is a USER callable, not an admin one, so `check_admin_audit_written` correctly does not classify it (checked: `getReportsQueue` and `resolveReport` are classified, `fileReport` is not).

SECURITY (the part worth reading): the Admin SDK bypasses firestore.rules, so the participant check that the rules give clients had to be written out server-side. Without it any signed-in account could name a stranger's job and message id and have the server copy that message into a report it could then read. Three refusals are enforced: non-participant (permission-denied), a message with no author (failed-precondition -- attribution is the entire value of the reference), and reporting your own message (invalid-argument). The SUBJECT is taken from the message's `senderId`, not from the caller's `subjectUid`, so a report cannot be filed against an innocent third party while carrying somebody else's message as its evidence.

COVERAGE DEFECT FOUND AND FIXED DURING THIS WORK, worth recording because it is a pattern: the first version put those three checks inline in `fileReport`. Disabling the participant check with `if (false && !isParticipant)` left every test passing -- 23/23 -- because `index.ts` has no unit test surface. The decision was moved to a pure `decideMessageReport` in reports.ts and re-tested: the same mutation now fails 1 test, and hard-coding the subject away from `senderId` fails 2. A security decision that no test can reach is verified by reading it, which is not verification.

NOT DONE: no client UI. A message cannot yet be reported FROM THE APP -- there is no long-press/overflow action in chat. This story's scope says 'Backend + app', so it stays VERIFICATION_PENDING, not DONE. NOT RUN: emulator, rules execution, CI, staging.
NOT DONE: no client UI. A message cannot yet be reported FROM THE APP -- there is no long-press/overflow action in chat. The story's scope says 'Backend + app', so it stays VERIFICATION_PENDING. NOT RUN: emulator, rules execution, CI, staging.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
IMPLEMENTED 2026-11-24 (backend). `fileReport` now accepts an optional `message: {jobId, messageId}`. The message is read from Firestore and the report stores what the DOCUMENT says, never what the caller says it says.

AC1 (a participant can report a specific message, referencing the id): `ReportRecord.messageRef` carries `{jobId, messageId, senderId, text, sentAt}`. Path is `jobs/{jobId}/messages/{messageId}` (confirmed against firestore.rules and the client's listener).

AC2 (the message is preserved for moderation even if a party later deletes the conversation): now CLOSED, and it took two separate mechanisms because there were two separate ways to lose the message.
  (a) A PARTY cannot delete it: `jobs/{jobId}/messages` is `allow delete: if false` in firestore.rules. Chat is an audit trail, deliberately append-only.
  (b) ACCOUNT DELETION could, and did. Two purge sites delete messages -- the wholesale loop over jobs the account POSTED (which removes both parties' messages, correctly, since it is their conversation) and the scoped `messagesToPurge` loop over jobs it WORKED. Only the second honoured anything, and it honoured nothing before this change: the wholesale loop deleted straight through any hold. Both now skip a message that is the evidence of an open report (`REPORT_STATUS.open` or `TRIAGING`), and the report independently stores a text snapshot, so the record survives even if a message is later purged for another reason. A failure to READ the reports queue counts the purge as pending rather than silently becoming 'nothing is held'.
  Held is not silent: `messagesHeldForModeration` names every kept message so the deletion notice can say what was retained and why, in the same shape as the payment and KYC holds. A silent exception would be indistinguishable from a bug.
  Verified: 3 new tests (held survives; held ids are named; purged and held are disjoint and together cover every own message). Mutation: dropping the `!held.has(...)` filter fails 2 of them.

AC3 (the reporter is not required to describe what the message says): the usual >=10-character `details` floor is waived when a message is attached, because that floor exists so an operator has something to act on and the message is better evidence than a retelling. Requiring it would make a harassment victim reproduce the harassment as the price of reporting it. A short note is still kept if given. Covered by a test that asserts the floor still applies WITHOUT a message.

AC4 (an audit row, in the moderation queue not the safety queue): the report goes to `reports` -- the moderation queue -- and never to `safety_incidents`, verified by reading the write. `firestore.rules` makes `reports` `allow write: if false` (Admin SDK only) and readable by the reporter or an admin, so the report row IS the audit row: attributed to `reportedBy`, timestamped, and not client-writable. `fileReport` deliberately does not write `admin_audit`: it is a USER callable, not an admin one, so `check_admin_audit_written` correctly does not classify it (checked: `getReportsQueue` and `resolveReport` are classified, `fileReport` is not).

SECURITY (the part worth reading): the Admin SDK bypasses firestore.rules, so the participant check that the rules give clients had to be written out server-side. Without it any signed-in account could name a stranger's job and message id and have the server copy that message into a report it could then read. Three refusals are enforced: non-participant (permission-denied), a message with no author (failed-precondition -- attribution is the entire value of the reference), and reporting your own message (invalid-argument). The SUBJECT is taken from the message's `senderId`, not from the caller's `subjectUid`, so a report cannot be filed against an innocent third party while carrying somebody else's message as its evidence.

COVERAGE DEFECT FOUND AND FIXED DURING THIS WORK, worth recording because it is a pattern: the first version put those three checks inline in `fileReport`. Disabling the participant check with `if (false && !isParticipant)` left every test passing -- 23/23 -- because `index.ts` has no unit test surface. The decision was moved to a pure `decideMessageReport` in reports.ts and re-tested: the same mutation now fails 1 test, and hard-coding the subject away from `senderId` fails 2. A security decision that no test can reach is verified by reading it, which is not verification.

NOT DONE: no client UI. A message cannot yet be reported FROM THE APP -- there is no long-press/overflow action in chat. This story's scope says 'Backend + app', so it stays VERIFICATION_PENDING, not DONE. NOT RUN: emulator, rules execution, CI, staging.
NOT DONE: no client UI. A message cannot yet be reported FROM THE APP -- there is no long-press/overflow action in chat. The story's scope says 'Backend + app', so it stays VERIFICATION_PENDING. NOT RUN: emulator, rules execution, CI, staging.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `REM-129` — Room-to-Firestore sync has no conflict test, so the offline merge is asserted only by inspection

- **Status:** `NOT_STARTED`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A test drives an offline status change and an offline payment through reconnection and asserts the server never sees a blind replay.
```

**Item 2**

```text
A stale write is rejected or reconciled explicitly, and the app explains the outcome.
```

**Item 3**

```text
The test fails when the replay guard is removed -- proved by removing it.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No sync-conflict test exists in the functions suite.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `REM-130` — Notifications are fire-and-forget: no history and no outbox, so a lost message is invisible

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Every notification attempt is recorded with its outcome, keyed to the job or account it concerns.
```

**Item 2**

```text
A failed send is retried from a durable outbox rather than lost with the process.
```

**Item 3**

```text
A person can see the notifications concerning them.
```

**Item 4**

```text
Delivery is never claimed because an API accepted the request.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No outbox or notification history collection exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-131` — Onboarding has no appointment step, so a worker who needs help must find a person

- **Status:** `NOT_STARTED`
- **Priority:** `LOW`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A worker can request an onboarding appointment and see it afterwards.
```

**Item 2**

```text
The appointment is distinct from a support ticket: a scheduled conversation, not a queue.
```

**Item 3**

```text
No appointment is booked into a calendar the platform does not control, and no SMS is sent from a dev environment.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No appointment entity exists in `functions/src`.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `REM-132` — There is no general support ticket, so an ordinary account question has no home

- **Status:** `IN_PROGRESS`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/supportTickets.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
firestore.rules
```

**Item 4**

```text
firestore.indexes.json
```

**Item 5**

```text
app/src/main/java/com/example/data/remote/SupportTicketModels.kt
```

**Item 6**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 7**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 8**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 9**

```text
app/src/main/java/com/example/ui/components/SupportTicketCenterSheet.kt
```

**Item 10**

```text
app/src/main/java/com/example/ui/components/AdminSupportTicketSheet.kt
```

**Item 11**

```text
app/src/main/java/com/example/ui/components/NavigationDrawer.kt
```

**Item 12**

```text
app/src/main/java/com/example/ui/screens/MainScreen.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A person can open a ticket with a subject and description and receive a reference.
```

**Item 2**

```text
A ticket has a status and a reply path; a closed ticket is not silently reopened by a new message.
```

**Item 3**

```text
Tickets are separate from bug reports, improvement suggestions, disputes and incidents.
```

**Item 4**

```text
An operator can work the queue with an audit row per action.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Local Functions build/lint/full suite PASS (2,983/2,983); the focused seven-file support/capability suite passed 105/105 and source guards pass. Hosted CI run 51943458131 passes backend build/tests plus Firestore handler/rules emulator jobs; run 51943458212 passes Android compile/JVM unit tests and Android Lint. No physical-device/UI verification of customer and operator ticket flows, and no production verification; keep IN_PROGRESS.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
2026-11-24: REM-132 remains IN_PROGRESS. Executed `npm run build`, `npm run lint`, and `npm test` in functions/; the full Functions suite passed 2,983/2,983. A focused seven-file related run passed 105/105, including support ticket flows, admin audit/roles, capability access and dispute-boundary regressions. Passed source guards: support route/capability parity (7 action gates, 12 drawer entries), capability enforcement (47 callable gates / 22 capabilities), admin audit classification (51 gated callables), handler registration, contract and ViewModel reachability, Firestore indexes (26/26), string resources/localisation and operator-sheet capability gating. Direct client access is denied by `firestore.rules`; emulator coverage is written but not executed. Android typed parser tests and navigation/sheets are written and source-wired; no Android compile, JVM/UI test, or device verification ran because Java/JDK and Android SDK are absent. No deployment or production action.

2026-12-26 verification: `npm --prefix functions run build` PASS; `npm --prefix functions run lint` PASS; `npm --prefix functions test` PASS (2,983/2,983). This local rerun does not execute Firestore rules/handler emulator tests or Android compile/JVM/UI/device tests; Java/JDK, Android SDK, Firebase CLI and emulator are unavailable. Keep IN_PROGRESS.

2026-12-26 hosted CI: run 51943458131 completed successfully, including Backend build and tests, Backend handler tests (Firestore emulator) and Firestore rules tests (emulator). Run 51943458212 completed successfully, including Kotlin compile, debug APK assembly, JVM unit tests and Android Lint. These shared suites supplement the locally executed Functions and source-guard evidence; they do not establish a physical-device/UI end-to-end customer/operator ticket flow. Keep IN_PROGRESS; no deployment or production verification.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-133` — An old app build can call the backend forever, so a breaking change has no floor

- **Status:** `NOT_STARTED`
- **Priority:** `HIGH`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
The server records a minimum supported app version and refuses calls below it with a distinguishable error.
```

**Item 2**

```text
The app turns that refusal into an update prompt rather than a generic error.
```

**Item 3**

```text
The floor is configurable without a client release.
```

**Item 4**

```text
Raising the floor is auditable and does not lock out a build that is still supported.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No version gate exists; `BuildConfig.VERSION_CODE` is sent but never checked.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-134` — Product analytics has no trusted source, so any dashboard would read client telemetry

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Analytics are computed from server-side records, not client telemetry.
```

**Item 2**

```text
Every surfaced figure names the collection and window it came from.
```

**Item 3**

```text
Counts reconcile with the underlying records when sampled by hand.
```

**Item 4**

```text
No figure is presented as complete when its source can lag.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No analytics module or aggregation exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-135` — The bug report cannot carry a screenshot, so a display defect must be described in words

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A screenshot can be attached to a report, stored privately and readable only by the reporter and triage.
```

**Item 2**

```text
An image is size-limited and type-checked before upload; the server does not trust the declared content type.
```

**Item 3**

```text
The image is never public and its storage rule is covered by a rules test.
```

**Item 4**

```text
A report without a screenshot remains valid.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. `bugReporting.ts` has no attachment field; `BugReportSheet.kt` collects text and diagnostics only.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-136` — A job cannot be booked for a future date, so every job is implicitly 'now'

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A job carries an optional scheduled start, and a job without one behaves exactly as today.
```

**Item 2**

```text
Dispatch for a scheduled job happens ahead of the start, not at posting time and not indefinitely early.
```

**Item 3**

```text
A worker sees the date before accepting.
```

**Item 4**

```text
Rescheduling and late arrival are modelled rather than handled as a cancellation.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No scheduled-start field exists on the job model.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-137` — Account deletion explains what is kept but not why, so the policy reads as an evasion

- **Status:** `NOT_STARTED`
- **Priority:** `LOW`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
The deletion screen states what is deleted, what is kept, why, and for how long.
```

**Item 2**

```text
Each retained category names its reason (tax, dispute limitation, safety).
```

**Item 3**

```text
The policy text is a resource string in both locales, not inline copy.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. The deletion flow states a retention period without a reason per category.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-138` — A profession and a service are the same object, so a plumber cannot be one thing offering three

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A profession record exists, distinct from a service, and a worker references one profession.
```

**Item 2**

```text
A worker can offer several services under their profession.
```

**Item 3**

```text
Qualification requirements attach to the profession and to the service where they differ.
```

**Item 4**

```text
Existing worker records migrate without losing their current service association.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. `ServiceTaxonomy.kt` holds 125 services; no profession entity exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-139` — The service catalogue is compiled Kotlin, so adding a category needs a Play release

- **Status:** `NOT_STARTED`
- **Priority:** `HIGH`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Services and categories are read from the server with the bundled list as an offline fallback.
```

**Item 2**

```text
A server-side addition reaches an existing install without a store update.
```

**Item 3**

```text
The fallback catalogue is versioned and an older client says so.
```

**Item 4**

```text
Qualification expectations are part of the server record, not only the client.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. `ServiceTaxonomy.kt` is a compiled object with exactly 125 services; no remote catalogue exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-140` — A service has no location limits, so a service that cannot travel is offered nationally

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A service may declare a maximum service radius, and dispatch respects it.
```

**Item 2**

```text
Absent a declared limit, the existing radius ladder applies unchanged.
```

**Item 3**

```text
A worker outside the limit is excluded before scoring, with a reason.
```

**Item 4**

```text
A resident is not shown a worker whose service area excludes them.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. The dispatch ladder is global; no per-service radius exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If an external Maps/geocoding API is used: usage-based billing may apply; no paid key or service is assumed.
```

---

### `REM-141` — There is no way to save a worker or rehire one, so repeat work starts from search

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A resident can save a worker and see the saved list.
```

**Item 2**

```text
A saved worker can be offered a job directly, subject to the existing eligibility rules.
```

**Item 3**

```text
Saving is private: the worker is not told and cannot see who saved them.
```

**Item 4**

```text
A saved worker who becomes unavailable or unverified is shown as such rather than silently dropped.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No favourites collection or UI exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-142` — There are no referral codes, so word of mouth is untracked and unrewarded

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A worker and a client each have a referable code, and an attributed sign-up is recorded.
```

**Item 2**

```text
A reward is granted once per genuine relationship and is reversible on a refund or a cancelled first job.
```

**Item 3**

```text
Self-referral, referral of an existing account and referral loops are refused.
```

**Item 4**

```text
Referral data is never readable by the referrer beyond their own count.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No referral entity, code or reward path exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-143` — A worker cannot see their own performance, so the score exists only as a surprise

- **Status:** `NOT_STARTED`
- **Priority:** `MEDIUM`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A worker sees completed count, response rate, cancellation rate, rating, repeat clients, average completion time and verification status.
```

**Item 2**

```text
Each figure names the window it covers and the records it came from.
```

**Item 3**

```text
A figure that cannot be computed honestly is shown as unavailable, never as zero.
```

**Item 4**

```text
Improvement areas derive from the same records and do not invent a target the platform has not set.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Not started.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
Not started. No worker analytics surface exists.
```

**Specific blockers recorded by the inventory extraction**

No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `REM-144` — A dispute has no human-readable reference, so 'quote your reference' is impossible

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/caseReference.ts
```

**Item 2**

```text
functions/src/bugReporting.ts
```

**Item 3**

```text
functions/src/disputeWorkflow.ts
```

**Item 4**

```text
functions/src/index.ts
```

**Item 5**

```text
functions/test/callables/adminSurfaceCapabilities.test.mjs
```

**Item 6**

```text
functions/test/callables/disputeClientBoundaryFlow.test.mjs
```

**Item 7**

```text
functions/test/disputeGateAdapter.test.mjs
```

**Item 8**

```text
functions/test/disputeWorkflow.test.mjs
```

**Item 9**

```text
functions/test/handlers.emulator.mjs
```

**Item 10**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 11**

```text
app/src/main/java/com/example/data/remote/DisputeFilingReceipt.kt
```

**Item 12**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 13**

```text
app/src/main/java/com/example/data/remote/SafetyOutcomes.kt
```

**Item 14**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 15**

```text
app/src/main/java/com/example/ui/components/AdminDisputeArbitrationSheet.kt
```

**Item 16**

```text
app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt
```

**Item 17**

```text
app/src/main/java/com/example/ui/screens/MainScreen.kt
```

**Item 18**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 19**

```text
app/src/main/res/values/strings.xml
```

**Item 20**

```text
app/src/main/res/values-sw/strings.xml
```

**Item 21**

```text
app/src/test/java/com/example/data/remote/DisputeFilingReceiptTest.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A dispute receives a reference at creation, in the same unambiguous alphabet as bug reports.
```

**Item 2**

```text
The reference is shown to both parties and to the operator, and is searchable.
```

**Item 3**

```text
The reference is minted server-side and unique.
```

**Item 4**

```text
A guard fails if a case type is added without a reference.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
Local 2026-11-24 Functions build/lint, full Node suite (2,954/2,954), focused dispute/reference suites (63/63), localization and syntax checks passed. Hosted CI run 51943458131 passes backend build/tests and Firestore handler/rules emulator jobs; run 51943458212 passes Android Kotlin compile/JVM unit tests and Android Lint. The handler job executes reference persistence/return/respondent-notice assertions and same-party concurrent-filing protection. No physical-device UI confirmation or emulator contention test proving daily sequence uniqueness for independent simultaneous jobs; keep IN_PROGRESS.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
IN_PROGRESS (2026-11-24). Functions TypeScript build and lint pass; full Node unit/callable suite passes 2,954/2,954 and the focused dispute/reference suites pass 63/63. Added explicit Android receipt tests for valid, malformed, missing, inconsistent and legacy id-only payloads, plus an admin callable-contract assertion that transports the optional reference exactly; these Kotlin tests are WRITTEN, NOT RUN; `./gradlew :app:testDebugUnitTest` stopped before test execution because JAVA_HOME is unset and `java` is absent from PATH. Strengthened the fake-Firestore admin search test to assert one exact `reference == DSP-...` query with limit 1 and rejection before a dispute query; added English/Swahili receipt/search resource assertions; localization guard and XML parsing pass. The emulator handler assertions for stored/returned/notice reference and preservation of jobId/jobRef, reportedBy/raisedBy and reportedUserId/respondentUid are WRITTEN and syntax-checked, NOT EXECUTED. Existing fake-Firestore concurrent sequence tests are not real Firestore concurrency evidence. No Android compile/JVM, Firestore emulator, handset, deployed-backend or production verification. Preserve all dispute IDs and migration aliases; keep IN_PROGRESS and do not claim integration or completion.

2026-12-26 hosted CI: run 51943458131 completed successfully, including Backend handler tests (Firestore emulator), Firestore rules tests (emulator) and backend build/tests; run 51943458212 completed successfully, including Kotlin compile, debug APK assembly, JVM unit tests and Android Lint. The handler suite executes dispute reference storage, returned receipt, respondent notice and same-party concurrent-filing protection. The Android JVM job executes the checked-in dispute receipt/contract test source set. This does not prove the physical-device UI, and the same-party concurrency case is not a real-emulator contention test of daily sequence allocation across independent simultaneous jobs. Keep IN_PROGRESS; no deployment or production verification.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
IN_PROGRESS (2026-11-24). The local Functions TypeScript build and lint pass; full pure Node unit/callable suite passes 2,953/2,953 and focused dispute/reference tests pass 93/93. Tests cover shared formatter rules, dictation-safe alphabet/UTC sequence, transactionally stored/returned/notified dispute references, fake-Firestore concurrent allocation, malformed/exact admin search, historical adapter compatibility and source wiring. The Android flow validates a bound server receipt and displays/searches the public reference in code, but Kotlin compile/JVM tests were not run because Java/Gradle are unavailable. No Firestore emulator, handset, deployed backend or production verification. Keep IN_PROGRESS; do not claim integration or completion.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "L — 1–3 engineer-weeks",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 20 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `REM-145` — Operator entries in the drawer are gated by a host boolean, not by a capability check

- **Status:** `IN_PROGRESS`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/data/remote/AdminOperatorDrawerAccess.kt
```

**Item 2**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 3**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 4**

```text
app/src/main/java/com/example/ui/components/NavigationDrawer.kt
```

**Item 5**

```text
app/src/main/java/com/example/ui/screens/MainScreen.kt
```

**Item 6**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 7**

```text
app/src/test/java/com/example/data/remote/AdminOperatorDrawerAccessTest.kt
```

**Item 8**

```text
scripts/check_admin_capability_parity.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Drawer visibility for each operator entry derives from the same capability the callable requires.
```

**Item 2**

```text
A person without the capability does not see the entry; a person with it always does.
```

**Item 3**

```text
A stale or absent capability reads as no access, never as access.
```

**Item 4**

```text
The host boolean is removed rather than left as an override.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
PASS: node scripts/check_admin_capability_parity.mjs (7 action gates and 11 drawer entries); node scripts/check_admin_sheets_capability_gated.mjs; node scripts/check_firestore_rules_admin_gating.mjs; node --check scripts/check_admin_capability_parity.mjs; git diff --check. BLOCKED locally: ./gradlew :app:testDebugUnitTest --tests com.example.data.remote.AdminOperatorDrawerAccessTest could not start because JAVA_HOME is unset and no java executable is installed; Android compilation and JUnit results remain unverified.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
An executed guard/test or a read of the code path, cited in verification_note.
```

- **verification_note:**

```text
IN_PROGRESS. Reviewed all 11 drawer mappings against their opening callables and the separate licence review action; the existing parity guard passes 7 action gates plus 11 drawer entries. NavigationDrawer has no isAdminUnlocked parameter or fallback. Non-granted, loading, unavailable, malformed, and absent-capability states return no entries through AdminAccess.has. Each drawer open invalidates the prior state before publishing open, force-refreshes the Firebase ID token before getAdminAccess, and uses a request generation so a late old response cannot overwrite the current fail-closed result. Maintenance status, user-facing safety/report flows, announcement reading, and personal safety-appeal submission remain public routes. Node capability/rules guards, story-status/coverage checks, Functions build, full pure Node suite (2,949/2,949), JSON check, and git diff --check pass. Android Kotlin tests/compile remain unverified: Gradle cannot start because the environment has no JDK (JAVA_HOME unset, no java command). No commit, push, CI rerun, backend authorization change, deployment, migration, or financial action.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
IN_PROGRESS. Reviewed all 11 drawer mappings against their opening callables and the separate licence review action; the existing parity guard passes 7 action gates plus 11 drawer entries. NavigationDrawer has no isAdminUnlocked parameter or fallback. Non-granted, loading, unavailable, malformed, and absent-capability states return no entries through AdminAccess.has. Each drawer open invalidates the prior state before publishing open, force-refreshes the Firebase ID token before getAdminAccess, and uses a request generation so a late old response cannot overwrite the current fail-closed result. Maintenance status, user-facing safety/report flows, announcement reading, and personal safety-appeal submission remain public routes. Node capability/rules guards, story-status/coverage checks, Functions build, full pure Node suite (2,949/2,949), JSON check, and git diff --check pass. Android Kotlin tests/compile remain unverified: Gradle cannot start because the environment has no JDK (JAVA_HOME unset, no java command). No commit, push, CI rerun, backend authorization change, deployment, migration, or financial action.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 8 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `SCN-003` — A worker becomes incapacitated during an active job

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `HIGH`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
the resident can raise it and the worker can raise it one-handed
```

**Item 2**

```text
a one-word note is accepted
```

**Item 3**

```text
an unrelated account cannot report on someone else's job
```

**Item 4**

```text
timers and money movement freeze
```

**Item 5**

```text
the settlement is proportional to recorded work
```

**Item 6**

```text
every screen says it does not contact emergency services
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
44 node:test cases (26 pure core + 20 callable integration incl. a contract-vs-export name check) + 8 JVM tests. Kotlin has NOT been compiled (no local JDK) and no device test has run.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Removing the emergency notice from handlingFor must fail a test
```

- **verification_note:**

```text
WIRED as of this round, and verified as far as this machine can verify it. BACKEND (verified: tsc clean, 2011/2011 unit tests, 124/125 guards — the one failure is the JDK-only lint report): four callables (`reportWorkerIncapacity`, `getIncapacityReport`, `withdrawIncapacityReport`, `getIncapacityQueue`); the money freeze is enforced in BOTH money paths — `performEscrowRelease` checks `jobData.moneyMovementFrozen` BEFORE the job-state decision (so a frozen job cannot report a misleading status error) and `performEscrowRefund` checks it at the top; report + job freeze + audit commit in ONE caller-owned transaction, so a freeze cannot exist without an attribution and vice versa. A mutation probe (`if (false && ...)` on both guards) made exactly the 3 freeze tests fail and left the inversion test green. The queue records GRANTED and DENIED reads to `sensitive_access_ledger`; the detail view records operator reads and refuses to log a stranger's id probe (so the ledger cannot be filled with enumeration noise). New composite index declared for worker_incapacity_reports(reportedByUid,createdAt). DEFECTS FOUND AND FIXED while wiring: (1) `ADMIN_AUDIT_ACTIONS` was missing FIVE actions the shipped code already writes (`SAFETY_APPEAL_DECIDE`, `MAINTENANCE_ENTERED`/`EXITED`, `ANNOUNCEMENT_PUBLISHED`/`WITHDRAWN`) — each would have thrown at runtime the first time it ran; (2) the callable was exported as `withdrawIncapacityReportCallable`, so the DEPLOYED NAME would not have matched the client contract — a NOT_FOUND with both sides looking correct, now caught by a test that compares contracts to real exports; (3) `FakeFirestore` silently dropped `{merge:true}` inside transactions, changing the meaning of a write; (4) the strings promised a callback ('our support team, who will call you back') that nothing in `functions/` can perform — no phone number is read and there is no outbound-call path — and a resident message reassured 'No one is in trouble', which the platform cannot know. Both removed, with a test that fails on any user-facing literal promising a callback. UI (compiled and JVM-tested on CI; still NOT device-tested): `WorkerIncapacitySheet` (emergency notice first, one-tap chips, withdraw), `IncapacityDeskSheet` (operator queue, note redacted, waiting minutes), drawer entry below the SOS desk, entry point above Cancel on each job card. Decisions that can be wrong are extracted into `IncapacityReportLogic` with 8 JVM tests. Firestore rules: the collection has no `match` block and Firestore denies every undeclared path, so a client cannot read, create, update or delete a report; that was IMPLICIT (resting on nobody adding a permissive wildcard), so `rules-test/firestore.rules.test.mjs` now executes it for the reporter, the other party and an operator-looking account -- 166 rules tests, pinned in CI. STILL OPEN: no device verification; no Luganda strings; settlement recommendation is a pure decision with no callable that acts on it. CORRECTION (this revision): the UI is no longer uncompiled, so that part of the old note is retired rather than left standing. `.github/workflows/android.yml` builds `:app:assembleDebug` and runs the JVM unit tests on every push and is green on 836b559 (run 48781857177). What is NOT established is device behaviour: the sheets ship in the APK but no handset has run them, and that is precisely why this story stays VERIFICATION_PENDING.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
WIRED as of this round, and verified as far as this machine can verify it. BACKEND (verified: tsc clean, 2011/2011 unit tests, 124/125 guards — the one failure is the JDK-only lint report): four callables (`reportWorkerIncapacity`, `getIncapacityReport`, `withdrawIncapacityReport`, `getIncapacityQueue`); the money freeze is enforced in BOTH money paths — `performEscrowRelease` checks `jobData.moneyMovementFrozen` BEFORE the job-state decision (so a frozen job cannot report a misleading status error) and `performEscrowRefund` checks it at the top; report + job freeze + audit commit in ONE caller-owned transaction, so a freeze cannot exist without an attribution and vice versa. A mutation probe (`if (false && ...)` on both guards) made exactly the 3 freeze tests fail and left the inversion test green. The queue records GRANTED and DENIED reads to `sensitive_access_ledger`; the detail view records operator reads and refuses to log a stranger's id probe (so the ledger cannot be filled with enumeration noise). New composite index declared for worker_incapacity_reports(reportedByUid,createdAt). DEFECTS FOUND AND FIXED while wiring: (1) `ADMIN_AUDIT_ACTIONS` was missing FIVE actions the shipped code already writes (`SAFETY_APPEAL_DECIDE`, `MAINTENANCE_ENTERED`/`EXITED`, `ANNOUNCEMENT_PUBLISHED`/`WITHDRAWN`) — each would have thrown at runtime the first time it ran; (2) the callable was exported as `withdrawIncapacityReportCallable`, so the DEPLOYED NAME would not have matched the client contract — a NOT_FOUND with both sides looking correct, now caught by a test that compares contracts to real exports; (3) `FakeFirestore` silently dropped `{merge:true}` inside transactions, changing the meaning of a write; (4) the strings promised a callback ('our support team, who will call you back') that nothing in `functions/` can perform — no phone number is read and there is no outbound-call path — and a resident message reassured 'No one is in trouble', which the platform cannot know. Both removed, with a test that fails on any user-facing literal promising a callback. UI (compiled and JVM-tested on CI; still NOT device-tested): `WorkerIncapacitySheet` (emergency notice first, one-tap chips, withdraw), `IncapacityDeskSheet` (operator queue, note redacted, waiting minutes), drawer entry below the SOS desk, entry point above Cancel on each job card. Decisions that can be wrong are extracted into `IncapacityReportLogic` with 8 JVM tests. Firestore rules: the collection has no `match` block and Firestore denies every undeclared path, so a client cannot read, create, update or delete a report; that was IMPLICIT (resting on nobody adding a permissive wildcard), so `rules-test/firestore.rules.test.mjs` now executes it for the reporter, the other party and an operator-looking account -- 166 rules tests, pinned in CI. STILL OPEN: no device verification; no Luganda strings; settlement recommendation is a pure decision with no callable that acts on it. CORRECTION (this revision): the UI is no longer uncompiled, so that part of the old note is retired rather than left standing. `.github/workflows/android.yml` builds `:app:assembleDebug` and runs the JVM unit tests on every push and is green on 836b559 (run 48781857177). What is NOT established is device behaviour: the sheets ship in the APK but no handset has run them, and that is precisely why this story stays VERIFICATION_PENDING.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 6 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `SCN-008` — Someone impersonates customer support

- **Status:** `VERIFICATION_PENDING`
- **Priority:** `HIGH`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

No files_likely_affected value was recorded in the source PRD.

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
the warning names the PIN, the code and the payment
```

**Item 2**

```text
a code issued for one purpose is refused for another
```

**Item 3**

```text
payout confirmation cannot be started by an inbound call
```

**Item 4**

```text
a near-miss number is not accepted as ours
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

```text
42 node:test cases (21 pure core + 21 callable integration) + 5 JVM tests. Kotlin has NOT been compiled (no local JDK) and no device test has run.
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

```text
Removing the purpose check must fail a test
```

- **verification_note:**

```text
WIRED as of this round. BACKEND (verified: tsc clean, 2032/2032 unit tests, 124/125 guards — the one failure is the JDK-only lint report): four callables. `getSupportContact` serves the number AND the never-asks sentence together, from `platform_config/support_contact`, so a screen cannot show one without the other and a leaked number is corrected server-side instead of needing a release. `checkSupportNumber` answers OURS / NOT_OURS / CANNOT_TELL — three answers, because forcing an un-runnable check into 'not us' tells somebody their genuine line is an impostor, and forcing it into 'us' clears a scammer. `reportSupportImpersonation` classifies FRAUD_LOSS > ACCOUNT_AT_RISK > ADVICE, redacts the note BEFORE truncating (a pasted code must not survive into the queue), and writes an audit row. `getImpersonationQueue` is `incident.read`, sorts FRAUD_LOSS first server-side, and records GRANTED and DENIED reads to `sensitive_access_ledger`. REAL BUG FOUND AND FIXED: `sameNumber` compared DIGITS ONLY, so a foreign number ending in our digits — `+44256700000001`, `+1256700000001`, `+999256700000001` — was reported as OUR SUPPORT LINE. That is the single worst answer this feature can give, and it was live in the pure module's own 21 tests. Fixed by refusing when both sides claim a country and they disagree, and by stripping a country code only from the INTERNATIONAL side; a bare national number with identical digits still matches (it may genuinely be ours) while `0700000001` still does not. Twelve regression assertions added, including four that were OURS before the fix. UI (compiled and JVM-tested on CI; still NOT device-tested): `SupportImpersonationSheet` (sentence first, three-state verdict, report form always available), `ImpersonationDeskSheet` (operator queue), a drawer entry placed ABOVE the bug report because the person looking for it is mid-fraud, and an operator desk entry. Decisions that can be wrong are extracted into `SupportCheckLogic` with 5 JVM tests. STILL OPEN: no Firestore rules for `support_impersonation_reports` (Firestore denies undeclared paths, but that is implicit and untested here, unlike the incapacity collection); `codeMayBeUsedFor` — the per-purpose OTP binding the story also covers — is implemented and tested as a pure decision but NOT yet consulted by `sendOtp`/`verifyOtp`, so that half of the scenario is still unwired; no Luganda strings; no device verification. CORRECTION (this revision): the UI is no longer uncompiled, so that part of the old note is retired rather than left standing. `.github/workflows/android.yml` builds `:app:assembleDebug` and runs the JVM unit tests on every push and is green on 836b559 (run 48781857177). What is NOT established is device behaviour: the sheets ship in the APK but no handset has run them, and that is precisely why this story stays VERIFICATION_PENDING.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `verification_note`

```text
WIRED as of this round. BACKEND (verified: tsc clean, 2032/2032 unit tests, 124/125 guards — the one failure is the JDK-only lint report): four callables. `getSupportContact` serves the number AND the never-asks sentence together, from `platform_config/support_contact`, so a screen cannot show one without the other and a leaked number is corrected server-side instead of needing a release. `checkSupportNumber` answers OURS / NOT_OURS / CANNOT_TELL — three answers, because forcing an un-runnable check into 'not us' tells somebody their genuine line is an impostor, and forcing it into 'us' clears a scammer. `reportSupportImpersonation` classifies FRAUD_LOSS > ACCOUNT_AT_RISK > ADVICE, redacts the note BEFORE truncating (a pasted code must not survive into the queue), and writes an audit row. `getImpersonationQueue` is `incident.read`, sorts FRAUD_LOSS first server-side, and records GRANTED and DENIED reads to `sensitive_access_ledger`. REAL BUG FOUND AND FIXED: `sameNumber` compared DIGITS ONLY, so a foreign number ending in our digits — `+44256700000001`, `+1256700000001`, `+999256700000001` — was reported as OUR SUPPORT LINE. That is the single worst answer this feature can give, and it was live in the pure module's own 21 tests. Fixed by refusing when both sides claim a country and they disagree, and by stripping a country code only from the INTERNATIONAL side; a bare national number with identical digits still matches (it may genuinely be ours) while `0700000001` still does not. Twelve regression assertions added, including four that were OURS before the fix. UI (compiled and JVM-tested on CI; still NOT device-tested): `SupportImpersonationSheet` (sentence first, three-state verdict, report form always available), `ImpersonationDeskSheet` (operator queue), a drawer entry placed ABOVE the bug report because the person looking for it is mid-fraud, and an operator desk entry. Decisions that can be wrong are extracted into `SupportCheckLogic` with 5 JVM tests. STILL OPEN: no Firestore rules for `support_impersonation_reports` (Firestore denies undeclared paths, but that is implicit and untested here, unlike the incapacity collection); `codeMayBeUsedFor` — the per-purpose OTP binding the story also covers — is implemented and tested as a pure decision but NOT yet consulted by `sendOtp`/`verifyOtp`, so that half of the scenario is still unwired; no Luganda strings; no device verification. CORRECTION (this revision): the UI is no longer uncompiled, so that part of the old note is retired rather than left standing. `.github/workflows/android.yml` builds `:app:assembleDebug` and runs the JVM unit tests on every push and is green on 836b559 (run 48781857177). What is NOT established is device behaviour: the sheets ship in the APK but no handset has run them, and that is precisely why this story stays VERIFICATION_PENDING.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 0 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `SAFETY-013` — A safety appeal is decided only by an operator holding appeal.decide

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `GAP-006` — `VERIFICATION_PENDING` — Role-based operator authorization replaces the claim boolean

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/test/callables/incidentCapability.test.mjs
```

**Item 3**

```text
scripts/check_capability_enforcement.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
decideSafetyAppeal requires appeal.decide
```

**Item 2**

```text
A safety_officer is refused with a message naming appeal.decide
```

**Item 3**

```text
A dispute_investigator is allowed and the audit row records the acting capability
```

**Item 4**

```text
check_capability_enforcement pins the new call site so it cannot be removed silently
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
node --test functions/test/callables/incidentCapability.test.mjs
```

**Item 2**

```text
node scripts/check_capability_enforcement.mjs
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
Created from the T-01 GAP-006 security design review (docs/security/GAP_006_AUTHORIZATION_SPEC.md). NOT_STARTED because no source change has been made; this row records a gap that had no story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: GAP-006 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `SAFETY-014` — An account recovery is decided by a different operator than the one who reviewed it

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `GAP-006` — `VERIFICATION_PENDING` — Role-based operator authorization replaces the claim boolean

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/src/adminRoles.ts
```

**Item 3**

```text
functions/test/callables/recoverySoD.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A decision path requires recovery.decide
```

**Item 2**

```text
The operator who reviewed a request cannot also decide it
```

**Item 3**

```text
support_officer is refused recovery.decide; safety_officer is allowed
```

**Item 4**

```text
A refusal is recorded in the hash-chained ledger
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

**Item 1**

```text
node --test functions/test/callables/recoverySoD.test.mjs
```

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

Unknown — not recorded in the source PRD; not inferred.

**Specific blockers recorded by the inventory extraction**

- Source field: `status_note`

```text
Created from the T-01 GAP-006 security design review (docs/security/GAP_006_AUTHORIZATION_SPEC.md). NOT_STARTED because no source change has been made; this row records a gap that had no story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: GAP-006 (VERIFICATION_PENDING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-001` — Canonical payment contracts

- **Status:** `IMPLEMENTING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/momoConfirmation.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Canonical payment contracts works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
collectionEvidence.test.mjs: 9 tests cover versioned collection evidence, independent escrow application, malformed money/timestamps, exact fee-link lookup, read failures and source wiring.
```

**Item 2**

```text
paymentContract.test.mjs: canonical UGX/provider/purpose/customer/job bindings, deterministic idempotency, lifecycle transitions, identifier validation and audit-event shape.
```

**Item 3**

```text
confirmationBindings.test.mjs and confirmationFailure.test.mjs: FakeFirestore tests cover immutable bindings, allowlisted status/success patches, verified failure evidence, audit sequencing and atomic abort on sequence collision.
```

**Item 4**

```text
collectionReferenceReservation.test.mjs, momoCollection.test.mjs and momoConfirmation.test.mjs: reservation, initiation acceptance/uncertainty, provider bindings and confirmation state regressions.
```

**Item 5**

```text
refundStatus.test.mjs and workerIncapacityFlow.test.mjs: cancellation amount requires exact applied collection evidence; price-only and changed-evidence cases fail closed.
```

- **integration_tests:**

**Item 1**

```text
refundCollectionBinding.test.mjs: 3 transaction-helper/fake-Firestore tests; real emulator and Android integration unexecuted.
```

**Item 2**

```text
collectionCurrencyMapping.test.mjs: assembled callable/fake-store failure-writer wiring; handlers.emulator.mjs adds a real-Firestore canonical failure/audit/no-escrow case for CI, not run locally.
```

- **security_tests:**

**Item 1**

```text
Reject historical SUCCESS/unversioned SUCCESSFUL, malformed timestamps, contradictory/missing bindings and coercible money/currency.
```

**Item 2**

```text
Firestore rules tests pin payer reads through clientUid, deny all client payment-audit-event access, and reject momo_transactions create/update/delete for owners, legacy admins and every role-scoped admin.
```

- **test_results:**

**Item 1**

```text
2026-11-24: npm --prefix functions run build passed.
```

**Item 2**

```text
2026-11-24: npm --prefix functions test: 2510 passed, 0 failed, 0 skipped; separate callable subset 341/341 passed.
```

**Item 3**

```text
Pure-core coverage gate: lines 97.05%, branches 90.29%, functions 96.63%; not whole-system coverage.
```

**Item 4**

```text
247 CI-declared guard commands and secret scan pass. Four compiled-code sabotage checks rejected; generated files restored.
```

**Item 5**

```text
docs/FULL_SYSTEM_PROGRESS.md records exact commands, limitations and per-story remaining work.
```

**Item 6**

```text
2026-11-24: Functions build passed; focused collectionReservation/confirmationBindings/momoConfirmation tests 61/61; full Functions suite 2,908/2,908. Firestore handler emulator suite not run locally because Java and Firebase CLI are unavailable.
```

**Item 7**

```text
2026-11-24: server-only ledger rule slice: role-parity tests 25/25; full Functions suite 2,908/2,908; pure-core coverage 95.86/90.96/95.32 and whole-code coverage 82.23/86.37/88.74 (line/branch/function); CI-integrity 95 assertions, story, registration and suite-count guards pass. Firestore emulator and Kotlin structural test not executed locally.
```

**Item 8**

```text
2026-11-24: retention catalog follow-up: Functions build passed; npm test 2,908/2,908; retention target check passed all 9 policy rows. The payments catalog lists all ten financial collections, including the private collection-reference registry, and pins reconciliation_reports as a known 400-day sweep conflict; the test is catalog consistency only.
```

**Item 9**

```text
2026-11-24: fee-link-only FULL-001 follow-up: Functions build passed; collectionEvidence tests 9/9; npm test 2,913/2,913; pure-core coverage 95.87/91.00/95.33, index-only 57.91/67.09/64.01, whole-code 82.27/86.40/88.75 (line/branch/function). Suite-count guard and coverage documentation check pass. Refund effect/provider behavior and gates remain unchanged; no emulator, Android, provider, deployment, or production acceptance is claimed.
```

**Item 10**

```text
2026-11-24: canonical payment-contract PR candidate: TypeScript build passed; Functions suite 2,940/2,940, callables 605/605, and pure-core coverage suite 2,335/2,335 passed at 95.23/90.64/95.32 (line/branch/function). CI-integrity guard passed 95 assertions, workflow structure passed, and handler test syntax passed. Firestore/rules and handler emulators, Android/Kotlin tests, provider compatibility, deployment and money movement remain unverified; production money movement stays disabled.
```

**Item 11**

```text
2026-11-24: FULL-001 continuation: new collections claim deterministic private registry documents for both payment-document ID and provider-reference alias in the reservation transaction; no legacy backfill is performed. applyRefundEffect now resolves funded amount only from the exact escrowLockedByTransactionId collection with matching job/payer, versioned SUCCESSFUL evidence, recorded escrow application and exact positive UGX amount; missing or contradictory funding locks remainingEscrowUgx to null and flags reconciliation rather than falling back to quoted job price; refund-history read/cap and effect-transaction failures attempt the same fail-closed marker. Build and npm test passed 2,946/2,946; pure-core coverage 2,338/2,338 at 95.17/90.68/95.00; refund funding focused tests 35/35. Real Firestore contention, rules emulator, Kotlin/Android, provider/operator acceptance, deployment and production money movement are not claimed; refund/payout gates remain false.
```

**Item 12**

```text
2026-11-24: current FULL-001 reverification: Functions TypeScript build and lint passed; npm test passed 2,946/2,946; focused canonical/payment/failure-writer/reservation/refund-binding tests passed 161/161; generated build-freshness and payment/rules static security guards passed; rules-test and handler emulator JavaScript syntax checks passed; git diff --check passed. The Firestore rules-emulator command was attempted but stopped before tests because Java is unavailable. npm run test:handlers timed out at 300 seconds: its first six handler-emulator cases failed with ECONNREFUSED 127.0.0.1:8080; remaining cases did not run. Android collection/status methods remain fail-closed and the collection callable is disabled; provider support is MTN sandbox only, Airtel is unsupported, and there is no external provider verification. Production collection, escrow, refund and payout remain disabled; FULL-001 remains IMPLEMENTING.
```

**Item 13**

```text
2026-11-24 continuation verification at b57504a4c1aa23e1e36ea2137a201c32582f0473: local Functions TypeScript build, lint, and full npm test passed 2,946/2,946 (0 failures, 0 skipped); payment-channel, Firestore-rule admin-gating, story-status, suite-count, emulator JavaScript syntax, and git diff checks passed. Local discovery found no Java/JDK, Firebase CLI, or Android SDK; port probe 127.0.0.1:8080 returned ECONNREFUSED, so local Firestore/rules/handler/Android execution was not performed. The recorded handler timeout is explained by no emulator listening: the Node test script does not start Firebase, and CI wraps it in firebase emulators:exec. Exact-head GitHub CI on b57504a4c1aa23e1e36ea2137a201c32582f0473 passed 303/303 handler tests against Firestore emulator and 219 runnable Firestore rules tests with 13 gated Storage cases skipped (https://github.com/oloyaisaac/skills-exchange/actions/runs/51753558041); Android CI passed Compile and unit tests and Release build (R8 + shrink) (https://github.com/oloyaisaac/skills-exchange/actions/runs/51753558127). Android collection initiation/status remain fail-closed; the createMoMoCollection server gate remains disabled; OUTBOUND_PAYOUTS_ENABLED and REFUNDS_ENABLED remain false. No provider, physical-device, deployment, production, or money-movement acceptance is claimed; FULL-001 remains IMPLEMENTING.
```

**Item 14**

```text
2026-11-24 cancellation funding-validation continuation: Functions build and lint pass; npm test passes 2,946/2,946; test:coverage passes at 95.17% line, 90.69% branch, 95.00% function; focused cancellation/refund and incapacity callable tests pass 61/61, and edited emulator test scripts pass node --check. Cancellation amount is derived from the exact job-bound applied collection and revalidated transactionally; job prices and escrow labels are not collection evidence, prior refund/payout history fails closed, and any recorded amount is owed/pending rather than claimed as refunded. Firestore handler suite was not run locally because Java and Firebase CLI are absent. No emulator, provider, deployment, or production money-movement acceptance; collection/refund/payout gates remain disabled; FULL-001 remains IMPLEMENTING.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: canonical collection evidence is connected to confirmation/refund/push consumers, and confirmation persistence enforces immutable bindings and allowlisted status/evidence writes. Static source inventory found four direct momo_transactions mutation helpers: collectionReservation.ts creates the pending row, confirmationUpdate.ts performs guarded allowlisted non-success status updates, confirmationFailure.ts commits versioned provider-verified FAILED evidence and audit without changing escrow, and confirmationSuccess.ts commits versioned SUCCESSFUL evidence plus any eligible escrow lock atomically. No direct production delete path was found in functions/src. Other references include reservation/reference lookup, exact bound refund reads, quote-history blockers, deletion blockers and subject export. Reader review: recordPlatformFee now resolves its optional link from the exact escrowLockedByTransactionId document with matching job/payer and SUCCESSFUL v1 plus escrow-application evidence; applyRefundEffect now reads only the job's exact collection pointer inside its effect transaction, verifies job/payer and versioned success/escrow evidence plus positive safe UGX amount, and has no collection-status scan or job-price fallback. The separate refunds.status == SUCCESS query is the refund record's vocabulary. Current refund reservation uses exact escrowLockedByTransactionId plus versioned success/escrow evidence, but refund request/status gates remain false; reconcile the legacy post-refund path before enablement. Retention: the scheduled sweep executes RETENTION_POLICY only; LEGAL_HOLDS is declarative and not consulted. The payments catalog now enumerates ten financial collections, including the private momo_transaction_reference_registry: momo_transactions, momo_transaction_reference_registry, momo_payouts, payouts, refunds, platform_fees, reconciliation_reports, wallet_entries, wallets, and wallet_withdrawals. reconciliation_reports is a known conflict: account-deletion source classifies it as financial and the payments catalog declares 2,555 days, but the collection-wide sweep purges it after 400 days. The test compares individual collection names and requires every actual overlap to match sweepConflicts; this is catalog consistency/conflict detection only, not sweep exclusion or legal-hold enforcement. No financial pseudonymization or seven-year expiry lifecycle is implemented; account deletion blocks on payment evidence without pseudonymizing it. Functions build and npm test passed (2,908/2,908); check_retention_targets.mjs passed all 9 policy rows. recordPlatformFee now resolves its optional link from the exact escrowLockedByTransactionId document with matching job/payer, SUCCESSFUL v1 evidence, and recorded escrow application; missing, malformed, mismatched, or unreadable evidence yields null and no job/status scan remains. Five focused fee-link regressions exercise exact lookup, legacy fallback denial, invalid evidence/binding, read failure, and source wiring. applyRefundEffect's legacy funded-amount scan/fallback is removed; a pure resolver and source-wiring regression pin exact bound funding, but the real provider-backed refund effect remains unexecuted because refund request/status gates remain false. Only optional fee-ledger link metadata changed; no fee arithmetic, payout/refund behavior, or production enablement changed. No emulator, Android, provider, deployment, or production acceptance is claimed. FULL-001 remains IMPLEMENTING.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Contract migration across all financial, ledger, Android and reconciliation readers is unfinished; do not enable payments.
```

- Source field: `limitations`

```text
No production provider proof; no actual emulator transaction races executed locally.
```

- Source field: `limitations`

```text
The role-scoped Firestore emulator cases were not executed because the attempted Firebase CLI start requires Java; Kotlin structural tests were not run locally.
```

- Source field: `limitations`

```text
Local Firestore/Android suites did not run in this sandbox; exact-head CI executed Firestore handler/rules emulators and Android JVM/build checks. No deployed provider, physical-device, deployment, production, or cross-system acceptance has been performed.
```

- Source field: `limitations`

```text
The Android FirebaseService collection initiation and status methods currently return fail-closed results without invoking the callable, while createMoMoCollection is gated off; authorized Android end-to-end acceptance is not established.
```

- Source field: `limitations`

```text
The payment adapter is MTN_MOMO-only and sandbox-configured; Airtel Money is not integrated or selectable, and no external MTN provider verification, approval, or production acceptance was performed.
```

- Source field: `limitations`

```text
Financial hold enforcement and post-window pseudonymization are not implemented; reconciliation_reports remains a 400-day sweep target despite the declared 2,555-day payment hold.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "XL — 3–8 engineer-weeks",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-002` — Collection initiation

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts
- `FULL-021` — `IMPLEMENTING` — Authoritative quotes

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/momoCollection.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Collection initiation works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-003` — Collection reservation

- **Status:** `IMPLEMENTING`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/collectionReservation.ts
```

**Item 2**

```text
functions/test/callables/collectionReferenceReservation.test.mjs
```

**Item 3**

```text
functions/test/handlers/collectionReferenceReservation.emulator.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Collection reservation works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Existing8 collectionReservation.test.mjs cases pass unchanged; full2241core pass.
```

- **integration_tests:**

**Item 1**

```text
Six compiled initiation/reservation helper cases with FakeFirestore: new regression0pass6fail ->6pass, existing+new14pass. Not an assembled callable or provider test.
```

**Item 2**

```text
One actual Firestore transaction contention/legacy-collision case written/syntax checked NOT RUN locally; different canonical IDs test query contention. Fake concurrency explicitly serialized and not isolation proof.
```

- **security_tests:**

**Item 1**

```text
Malformed IDs never touch database; cross-namespace collisions never mutate payment/job or disclose foreign reference; initiation acquires token but cannot issue RequestToPay after collision.
```

**Item 2**

```text
Duplicate replay and lookup-error fail-closed cases; independent alias/document-check mutations fail3/1tests and exact compiled bytes restored.
```

- **test_results:**

**Item 1**

```text
Fresh2709baseline; final TypeScript build2715/2715backend=2241core+474callable0fail/skip.
```

**Item 2**

```text
Core96.66/90.51/96.48; entry52.82/67.33/58.49; whole79.67/85.96/86.90. Handler pin282includes one unrun case; prior mergedPR237 had281handlers/215runnable rules green.
```

**Item 3**

```text
Final253/253 sequential CI-declared simple guard command invocations,474/474 separate callable subset,14/14 targeted reservation cases,5-document coverage consistency,125-module compiler parity, secret/whitespace and scoped preservation checks pass. No real emulator/provider acceptance for this new slice.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: reference collision prevention connected to existing transaction/initiation path and local helper regressions pass; canonical/history/writer, real Firestore contention and provider/Android acceptance remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Independent fail-closed slice before FULL-001 migration, not completed dependency or collection enablement.
```

- Source field: `limitations`

```text
No registry/history migration; arbitrary privileged writers can still introduce/retarget aliases. Audit immutable bindings, all writers/importers and historical duplicates before global uniqueness claims.
```

- Source field: `limitations`

```text
Real Firestore query/phantom contention, operator recovery/Android/authorized provider acceptance remain unverified for this new slice.
```

- Source field: `limitations`

```text
Normal live initiation derives canonical ID from provider UUID; distinct canonical IDs in contention tests stress the helper beyond that normal writer contract.
```

- Source field: `limitations`

```text
Canonical entitlement, accepted quote/assignment provenance, durable interrupted/outcome recovery and full connected financial workflow remain unfinished.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-001 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-004` — Collection verification

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts
- `FULL-003` — `IMPLEMENTING` — Collection reservation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/momoConfirmation.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Collection verification works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-005` — Atomic collection escrow application

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-004` — `NOT_STARTED` — Collection verification

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/confirmationSuccess.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Atomic collection escrow application works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-006` — Collection failure recovery

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-003` — `IMPLEMENTING` — Collection reservation
- `FULL-005` — `NOT_STARTED` — Atomic collection escrow application

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Collection failure recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-007` — Real MoMo verification

- **Status:** `BLOCKED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-002` — `NOT_STARTED` — Collection initiation
- `FULL-004` — `NOT_STARTED` — Collection verification
- `FULL-005` — `NOT_STARTED` — Atomic collection escrow application
- `FULL-006` — `NOT_STARTED` — Collection failure recovery

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Real MoMo verification works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `blocker`

```text
No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.
```

- Source field: `limitations`

```text
No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-002 (NOT_STARTED), FULL-004 (NOT_STARTED), FULL-005 (NOT_STARTED), FULL-006 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-008` — Automatic reconciliation

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts
- `FULL-006` — `NOT_STARTED` — Collection failure recovery

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Automatic reconciliation works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-009` — Manual reconciliation

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-008` — `NOT_STARTED` — Automatic reconciliation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Manual reconciliation works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-008 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-010` — Refund eligibility

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts
- `FULL-005` — `NOT_STARTED` — Atomic collection escrow application

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/refund.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Refund eligibility works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
refund.test.mjs and refundReservationRetry.test.mjs: all 17 pre-existing assertions/test cases preserved with evidence-shaped success fixtures.
```

**Item 2**

```text
collectionEvidence.test.mjs: 4 new financial trust-boundary cases.
```

- **integration_tests:**

**Item 1**

```text
refundCollectionBinding.test.mjs: 3 tests call the real reservation helper with fake Firestore; passing.
```

**Item 2**

```text
Existing real-emulator refund/cancellation/concurrency fixtures upgraded to current writer evidence; NOT EXECUTED locally.
```

- **security_tests:**

**Item 1**

```text
Legacy success, provider success without escrow, malformed timestamp, mismatched owner/job/collection, missing payer, non-UGX and coercible amounts all refused without reservation writes.
```

- **test_results:**

**Item 1**

```text
2026-11-24: npm --prefix functions run build passed.
```

**Item 2**

```text
2026-11-24: npm --prefix functions test: 2510 passed, 0 failed, 0 skipped; separate callable subset 341/341 passed.
```

**Item 3**

```text
Pure-core coverage gate: lines 97.05%, branches 90.29%, functions 96.63%; not whole-system coverage.
```

**Item 4**

```text
247 CI-declared guard commands and secret scan pass. Four compiled-code sabotage checks rejected; generated files restored.
```

**Item 5**

```text
docs/FULL_SYSTEM_PROGRESS.md records exact commands, limitations and per-story remaining work.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: canonical evidence/job binding eligibility fixes implemented; external integration and policy-dependent workflow completion are unverified.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No real-emulator/MTN execution. Refund history provenance and post-release/partial-fee policy require remaining FULL-011–015 work; this story is not complete.
```

- Source field: `limitations`

```text
REFUNDS_ENABLED remains false.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-011` — Refund idempotency

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-010` — `TESTING` — Refund eligibility

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/refundReservation.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Refund idempotency works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-012` — Refund execution

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-011` — `NOT_STARTED` — Refund idempotency

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Refund execution works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-013` — Refund status verification

- **Status:** `BLOCKED`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: Verified refund-specific provider status API/adapter is unavailable; the existing collection query is not refund evidence. Obtain owner-authorized isolated provider environment and verified refund request/status reference contract, implement the adapter, and execute duplicate/timeout/delayed/interrupted verification before enabling this feature.. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-012` — `NOT_STARTED` — Refund execution

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/refundStatus.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Refund status verification works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
refundStatus.test.mjs: 27 passing cases including 4 added in this continuation. The unsafe prior missing-money-success assertion was strengthened to require reconciliation.
```

- **integration_tests:**

**Item 1**

```text
Complete backend suite executed with real compiled modules and fake-Firestore callable tests; real refund-provider integration remains unexecuted.
```

- **security_tests:**

**Item 1**

```text
Missing, malformed, coercible, fractional or mismatched monetary evidence requires reconciliation.
```

**Item 2**

```text
Collection-status provenance, missing/wrong refund reference and missing adapter provenance cannot mark either refund success or failure.
```

- **test_results:**

**Item 1**

```text
2026-11-24: npm --prefix functions run build passed.
```

**Item 2**

```text
Final restored-code npm --prefix functions test: 2524 passed / 0 failed / 0 skipped; includes 347 callable/fake-Firestore cases.
```

**Item 3**

```text
Pure-core coverage gate after all production edits: 97.06% lines / 90.33% branches / 96.63% functions.
```

**Item 4**

```text
Four continuation sabotage checks rejected mutual-block/radius/refund-provenance/currency regressions (2/2/1/2 failed cases respectively); compiled output restored exactly.
```

**Item 5**

```text
Real emulator and Android integration remain unexecuted; no provider calls or financial enablement.
```

**Item 6**

```text
Final rerun: all 247 CI guard commands, separate callable suite 347/347, secret scan, emulator-file syntax and diff whitespace checks pass.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
BLOCKED: pure monetary/provenance policy is hardened and tested, but the required refund-specific adapter/provider evidence does not exist. Gates remain off.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `blocker`

```text
Verified refund-specific provider status API/adapter is unavailable; the existing collection query is not refund evidence. Obtain owner-authorized isolated provider environment and verified refund request/status reference contract, implement the adapter, and execute duplicate/timeout/delayed/interrupted verification before enabling this feature.
```

- Source field: `limitations`

```text
No authenticated refund-specific provider response contract or adapter has been verified.
```

- Source field: `limitations`

```text
Atomic refund effects/recovery remain FULL-014/015, and must not be inferred from status-policy hardening.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-012 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-014` — Refund recovery

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-013` — `BLOCKED` — Refund status verification

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Refund recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-015` — Atomic refund effects

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-014` — `NOT_STARTED` — Refund recovery

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Atomic refund effects works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-016` — Payout execution

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts
- `FULL-020` — `NOT_STARTED` — Financial ledger

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/payoutReservation.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Payout execution works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-017` — Payout recovery

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-016` — `NOT_STARTED` — Payout execution

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Payout recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-018` — Material advances

- **Status:** `BLOCKED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-016` — `NOT_STARTED` — Payout execution
- `FULL-017` — `NOT_STARTED` — Payout recovery

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/advanceReservation.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Material advances works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `blocker`

```text
D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts.
```

- Source field: `limitations`

```text
D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-019` — Atomic dispute settlement

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-010` — `TESTING` — Refund eligibility
- `FULL-016` — `NOT_STARTED` — Payout execution

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Atomic dispute settlement works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-020` — Financial ledger

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts
- `FULL-005` — `NOT_STARTED` — Atomic collection escrow application
- `FULL-015` — `NOT_STARTED` — Atomic refund effects

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/feeLedger.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Financial ledger works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-021` — Authoritative quotes

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Authoritative quotes works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
functions/test/quoteWorkflow.test.mjs
```

**Item 2**

```text
app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt
```

- **integration_tests:**

**Item 1**

```text
functions/test/callables/quoteWorkflowFlow.test.mjs
```

**Item 2**

```text
functions/test/handlers/quoteWorkflow.emulator.mjs
```

- **security_tests:**

**Item 1**

```text
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
```

**Item 2**

```text
Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
```

- Source field: `limitations`

```text
Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-022` — Quote submission

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-021` — `IMPLEMENTING` — Authoritative quotes

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Quote submission works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
functions/test/quoteWorkflow.test.mjs
```

**Item 2**

```text
app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt
```

- **integration_tests:**

**Item 1**

```text
functions/test/callables/quoteWorkflowFlow.test.mjs
```

**Item 2**

```text
functions/test/handlers/quoteWorkflow.emulator.mjs
```

- **security_tests:**

**Item 1**

```text
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
```

**Item 2**

```text
Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
```

- Source field: `limitations`

```text
Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-023` — Quote acceptance

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-022` — `IMPLEMENTING` — Quote submission

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Quote acceptance works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
functions/test/quoteWorkflow.test.mjs
```

**Item 2**

```text
app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt
```

- **integration_tests:**

**Item 1**

```text
functions/test/callables/quoteWorkflowFlow.test.mjs
```

**Item 2**

```text
functions/test/handlers/quoteWorkflow.emulator.mjs
```

- **security_tests:**

**Item 1**

```text
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
```

**Item 2**

```text
Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
```

- Source field: `limitations`

```text
Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-024` — Job synchronization

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-023` — `IMPLEMENTING` — Quote acceptance

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/data/remote/JobSyncPolicy.kt
```

**Item 2**

```text
app/src/main/java/com/example/data/repository/JobMirrorRetryQueue.kt
```

**Item 3**

```text
app/src/test/java/com/example/data/PendingActionDrainTest.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Job synchronization works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
functions/test/quoteWorkflow.test.mjs
```

**Item 2**

```text
app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt
```

**Item 3**

```text
Four additional QuoteWorkflowDecoderTest cases: immutable cached-row refresh, strict arrival boolean/whole-response rejection, confirmed inventory withdrawal versus offline preservation, and second-device hydration without a catalog row; Android execution pending CI.
```

**Item 4**

```text
Eight added Room/coordinator regressions for late-page enqueue, failed-row preservation, concurrent producers and drains, binding conflicts, newer edits during transport, cancellation, purge and uncertain exceptions. Written; actual Android CI required.
```

- **integration_tests:**

**Item 1**

```text
functions/test/callables/quoteWorkflowFlow.test.mjs
```

**Item 2**

```text
functions/test/handlers/quoteWorkflow.emulator.mjs
```

**Item 3**

```text
Two added fake-Firestore callable cases pass for private/no-write legacy lifecycle readback; one real-Firestore handler case written, execution pending CI (285 expected total).
```

- **security_tests:**

**Item 1**

```text
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
```

**Item 2**

```text
Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.
```

**Item 3**

```text
2026-11-24 lifecycle slice at0e2fae7: build,19focused and2760backend pass (2255core+505callable,0fail/skip); all255local documentation commands pass. PR CI49869265035 and Android49869264900 SUCCESS, push CI49869250282 and Android49869250365 SUCCESS. Real285handlers/215rules/Auth/SOS and Android compile/unit/lint/JaCoCo/R8 pass, including four new decoder regressions. Core95.78/90.68/95.34, whole80.37/86.14/87.69; floors unchanged. No physical-device/provider/deployment claim; full acceptance remains unfinished.
```

**Item 4**

```text
2026-11-24 reconnect slice at8589ca8: PR CI49879601926 and Android49879601918 SUCCESS; push CI49879587770 and Android49879587448 SUCCESS. Android debug/APK/JVM/lint/JaCoCo/R8 pass including8new Room/coordinator regressions. Local build+2760backend tests (0fail/skip) and255documentation commands pass; real285handlers/215rules/Auth/SOS/supply-chain/secrets/docs pass. Queue copy describes unconfirmed delivery without inviting blind duplicates. No physical-device/provider/deployment claim; IMPLEMENTING, NOT READY.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
```

- Source field: `limitations`

```text
Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.
```

- Source field: `limitations`

```text
This is existing job-mirror queue recovery, not authoritative migration of retired writes or complete lifecycle/offline cache. Serialization is per repository queue instance; real device/reconnect/mixed-APK acceptance remains required.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-023 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-025` — Dispatch eligibility and pauses

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/matching/acceptance.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
functions/src/matching/contactEligibility.ts
```

**Item 4**

```text
functions/src/matching/dispatchRunner.ts
```

**Item 5**

```text
functions/src/messaging/queue.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Dispatch eligibility and pauses works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
matchingAcceptance.test.mjs and matchingDispatchRunner.test.mjs: prior 6 pause/retry cases pass.
```

**Item 2**

```text
acceptanceEligibility.test.mjs: 4 new shared-policy cases for skill/location/freshness/radius/blocks/provider gates.
```

**Item 3**

```text
dispatchContactEligibility.test.mjs: 14 passing cases covering mutual-query bounds, current contact gates, stale discovery, revoked consent, errors and transaction-retry revocation; delivery stays outside transaction retries.
```

- **integration_tests:**

**Item 1**

```text
dispatchCurrentEligibility.test.mjs: 17 real compiled callable/fake-Firestore cases, including 6 added in iterations 4–5.
```

**Item 2**

```text
handlers.emulator.mjs: 4 cumulative FULL-025 real-emulator cases written; two added for block-after-contact and moved-outside-radius; NOT EXECUTED locally.
```

**Item 3**

```text
dispatchContactDelivery.test.mjs: 10 production scheduled-handler/fake-Firestore cases; real sweep and pending-SMS entry points with in-memory FCM/fetch transports. Includes FULL-052 canonical-status cases. No live/provider traffic.
```

- **security_tests:**

**Item 1**

```text
Either block direction refuses without revealing blocker identity; database failure cannot become absence of a block.
```

**Item 2**

```text
Current skill, out-of-radius/missing/invalid/stale/future locations, revoked opt-in, missing poster and self-assignment refuse with no job/attempt mutation.
```

**Item 3**

```text
Malformed/multibyte-overlength/path/control identifiers and coerced/unsafe attempt numbers refuse before database access.
```

**Item 4**

```text
Reverse blocks discovered and blocks added after discovery/before immediate SMS suppress delivery; current channel opt-out and expired attempts drop queued contacts without a transport call.
```

- **test_results:**

**Item 1**

```text
2026-11-24: npm --prefix functions run build passed.
```

**Item 2**

```text
Final restored-code npm --prefix functions test: 2524 passed / 0 failed / 0 skipped; includes 347 callable/fake-Firestore cases.
```

**Item 3**

```text
Pure-core coverage gate after all production edits: 97.06% lines / 90.33% branches / 96.63% functions.
```

**Item 4**

```text
Four continuation sabotage checks rejected mutual-block/radius/refund-provenance/currency regressions (2/2/1/2 failed cases respectively); compiled output restored exactly.
```

**Item 5**

```text
Real emulator and Android integration remain unexecuted; no provider calls or financial enablement.
```

**Item 6**

```text
Final rerun: all 247 CI guard commands, separate callable suite 347/347, secret scan, emulator-file syntax and diff whitespace checks pass.
```

**Item 7**

```text
Iteration 6, 2026-11-24: TypeScript build and complete backend suite 2549/2549 pass, 0 failures/skips; 2192 core and 357 callable/adapter cases.
```

**Item 8**

```text
Pure-core coverage: 97.10% lines, 90.38% branches, 96.85% functions. New contact module: 100% lines/functions, 91.55% branches.
```

**Item 9**

```text
Four iteration-6 compiled mutations rejected reverse discovery/final authorization/channel consent/canonical SMS statuses with 2/14/4/6 failures; exact bytes restored. Final repository guard results are recorded in docs/FULL_SYSTEM_PROGRESS.md.
```

**Item 10**

```text
Iteration6 final: restored complete suite2549/2549; separate callable/adapter subset357/357; all248 distinct current CI guard commands including required YAML differential pass. Secret scan, emulator-file syntax and temporary-index whitespace check pass; original342 story objects unchanged.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: assignment and contact-boundary regressions pass, including production scheduled-handler wiring with fake transports. Cross-job exclusivity, real Firestore races, Android and connected notification timing remain unverified.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Cross-job active assignment/exclusivity is unfinished; provider.busy alone is not an atomic cross-job reservation.
```

- Source field: `limitations`

```text
Real Firestore transaction races, actual Android acceptance and deployment remain unverified.
```

- Source field: `limitations`

```text
Contact permission is point-in-time; external FCM/SMS cannot be atomic with a subsequent block or preference write.
```

- Source field: `limitations`

```text
90-second SMS fallback versus default 25-second attempt and one-minute sweeps prevents timely delayed fallback; FULL-053 tracks redesign. Expired attempts must not be revived.
```

- Source field: `limitations`

```text
Broader notification preference/history/outbox and delivery recovery remain FULL-028; this gate rechecks master/channel switches, not every notification setting.
```

**Startability**

- Full story can start now: **Yes**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Yes — repository-only scope can start now; this is not permission to deploy, enable a service, or move money.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-026` — Real provider directory

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-025` — `TESTING` — Dispatch eligibility and pauses

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Real provider directory works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-025 (TESTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-027` — Accurate location

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-026` — `NOT_STARTED` — Real provider directory

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Accurate location works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-026 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If an external Maps/geocoding API is used: usage-based billing may apply; no paid key or service is assumed.
```

---

### `FULL-028` — Durable notifications

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-024` — `IMPLEMENTING` — Job synchronization

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Durable notifications works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-024 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `FULL-029` — Reliable chat and pagination

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 2**

```text
app/src/main/java/com/example/data/remote/ChatSendCoordinator.kt
```

**Item 3**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 4**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 5**

```text
app/src/main/java/com/example/ui/components/ChatDrawer.kt
```

**Item 6**

```text
app/src/main/java/com/example/ui/screens/MainScreen.kt
```

**Item 7**

```text
app/src/main/res/values/strings.xml
```

**Item 8**

```text
app/src/test/java/com/example/data/remote/ChatSendScenarios.kt
```

**Item 9**

```text
app/src/test/java/com/example/data/remote/ChatSendCoordinatorTest.kt
```

**Item 10**

```text
app/src/test/java/com/example/data/remote/ChatPerspectiveContractTest.kt
```

**Item 11**

```text
rules-test/firestore.rules.test.mjs
```

**Item 12**

```text
verification/kotlin-check/run-chat-tests.sh
```

**Item 13**

```text
verification/kotlin-check/runner/ChatSendAssertions.kt
```

**Item 14**

```text
app/src/main/res/values-sw/strings.xml
```

**Item 15**

```text
verification/kotlin-check/README.md
```

**Item 16**

```text
app/src/main/java/com/example/data/remote/ChatHistory.kt
```

**Item 17**

```text
app/src/main/java/com/example/data/remote/ChatIntentStore.kt
```

**Item 18**

```text
app/src/main/java/com/example/data/repository/RoomChatIntentStore.kt
```

**Item 19**

```text
app/src/main/java/com/example/data/db/Daos.kt
```

**Item 20**

```text
TASKS.md
```

**Item 21**

```text
audit/REVIEWER_30.md
```

**Item 22**

```text
app/src/main/java/com/example/ui/components/ChatThreadPanel.kt
```

**Item 23**

```text
app/src/test/java/com/example/data/remote/ChatHistoryScenarios.kt
```

**Item 24**

```text
app/src/test/java/com/example/data/remote/ChatHistoryTest.kt
```

**Item 25**

```text
app/src/test/java/com/example/data/ChatSenderIdentityF5SecurityTest.kt
```

**Item 26**

```text
app/src/test/java/com/example/ui/CriticalFlowComposeTest.kt
```

**Item 27**

```text
app/src/main/java/com/example/data/repository/RoomChatDraftStore.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Reliable chat and pagination works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Nine shared executable Kotlin scenarios; JUnit wrappers written. Local pure runner executes actual coordinator using compiler/coroutines with no Firebase/Android stubs.
```

**Item 2**

```text
Six source-contract methods executed with minimal JUnit declarations, NOT a JUnit or Android SDK run.
```

**Item 3**

```text
21shared executable pure Kotlin scenarios pass (prior9+5persistence/session+7history); store port substituted, NOT a Room execution test.
```

**Item 4**

```text
Three Room regressions written in ChatSenderIdentityF5SecurityTest; Android JUnit not run locally.10source-contract methods executed using minimal JUnit declarations, not real JUnit.
```

**Item 5**

```text
Two additional shared pure coordinator scenarios pass locally: account-bound draft access/purge serialization and acknowledgement/purge ordering (23 total send/history scenarios). Four Room regressions and two Compose restoration/error/retry cases written; Android execution pending CI.
```

**Item 6**

```text
2026-11-24: explicit same-identity recovery adds two pure coordinator cases (25 send/history scenarios total), a 200-intent Room cap regression and a pending-status-read-failure Compose regression; the new Room/Compose tests are written but not run locally.
```

- **integration_tests:**

**Item 1**

```text
Existing rules-test real-payload case expanded with missing-doc transactional create, exact read-only replay, conflict/concurrent-ID checks and unauthorized controls. Syntax checked, NOT RUN locally.
```

**Item 2**

```text
Full Android compile/unit/lint/R8 and Firebase SDK/Compose runtime/device workflow remain unverified for this slice.
```

**Item 3**

```text
Existing real rules read case expanded:205equal-time fixtures,200live boundary, exact older-page results, deleted cursor, participant controls and stranger denial. Syntax checked, NOT RUN locally.
```

- **security_tests:**

**Item 1**

```text
No unauthenticated send, no account-crossing success or shared intents; retained sender perspective/phone masking and append-only rules.
```

**Item 2**

```text
Two independent coordinator mutations forgetting retry ID/trusting changed account fail scenario runner; source restored by construction (mutated copies only).
```

**Item 3**

```text
Three independent copied-source mutations ignoring durable identity/dropping prior history/removing time order fail actual scenario runner; real Room and Firebase authority/lifecycle acceptance still required.
```

**Item 4**

```text
Signed-out/account-switch/private-cache generation checks prevent prior-session acknowledgement; no rule or monetary gate widened.
```

**Item 5**

```text
Recovery-list reads validate account/job/message identity and reject duplicate IDs; a stale card or malformed candidate cannot allocate a replacement identity or start transport. Same-text Send is blocked until the user uses the explicit retry action.
```

- **test_results:**

**Item 1**

```text
Production coordinator compiles under Kotlin2.2.10;9/9pure scenarios pass. Six source-contract checks pass with minimal JUnit declarations, no JUnit execution claim.
```

**Item 2**

```text
Unchanged backend2715/2715pass0fail/skip; real-rules syntax and chat-create contract guard pass. Android/Firestore execution acceptance pending.
```

**Item 3**

```text
Final253/253guard invocations pass after real Swahili/count corrections, no relaxed guard.9pure scenarios and6source contracts pass;2mutations rejected. Android/Firestore execution remains pending.
```

**Item 4**

```text
Iteration28 TypeScript build2715/2715backendpass0fail/skip;21pure Kotlin scenarios and10source-contract checks pass. Three Room regressions and expanded real Firestore query/rules assertions written, NOT RUN locally.
```

**Item 5**

```text
Iteration28 final253/253documentation guard invocations pass after removing retired uncalled ViewModel wrapper; secret/XML/rules-syntax checks pass.21pure Kotlin scenarios,10source contracts,3mutations rejected. Cumulative diff has5preexisting whitespace findings; actual Android/Room/Firestore execution pending.
```

**Item 6**

```text
PR238 CI found rules paging reference-bound rejection (214pass/1fail/13skip) and obsolete reservation rollback fixture (281pass/1fail). Production and rules cursor now use plain document ID; real Android SDK construction regression added. Collision control retained; rollback test stages both writes and injects real create precondition failure. Local build2715pass0fail/skip and installed Web SDK cursor construction pass; updated Android/emulator CI pending. IMPLEMENTING, NOT READY.
```

**Item 7**

```text
2026-11-24 draft recovery atf9316eb: PR CI49874048705 and Android49874048577 SUCCESS, push CI49874036056 and Android49874036486 SUCCESS. Android compile/APK/unit/lint/JaCoCo/R8 pass, including8new tests (4Room,2pure wrappers,2Compose); real285handlers/215rules/Auth/SOS and backend2760 pass. Local23pure scenarios,2lock-removal mutations rejected,255documentation commands pass. Prior disabled-field selector failure corrected with zero-edit-actions AND disabled-Send assertions, not weakened. No physical-device/provider/deployment claim; IMPLEMENTING, NOT READY.
```

**Item 8**

```text
2026-11-24 local explicit-recovery follow-up: Kotlin2.2.10 run-chat-tests.sh compiled the real pure coordinator/history sources and passed25/25 scenarios;10 ChatPerspectiveContractTest source checks passed with minimal JUnit declarations (not JUnit). UI-copy, test-registration, Room query-bound, story coverage/status, repository hygiene, Kotlin file-shape, chat-create contract, string XML parsing and partial Kotlin-stub checks passed (84 logic +41 callable-contract assertions). The new 201st-intent Room-cap and pending-status-read-failure Compose regressions are written but unrun; Android JUnit/Gradle, Room, Compose runtime, Firestore emulator/rules and device acceptance were not run. FULL-029 remains IMPLEMENTING/NOT READY.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: acknowledged send, disk-backed explicit same-identity recovery UI, cursor history and read/error UI connected. Kotlin2.2.10 pure runner 25/25 and10 source-contract checks pass with minimal JUnit declarations; guards and partial stubs pass. Room/Android/Gradle/Compose execution, Firebase/Firestore rules and device acceptance, plus durable post-ack UI receipt behavior remain unverified. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Local JRE installed from PyPI enables pure Kotlin checks only; Android SDK/dependencies and emulator binaries unavailable through allowed download hosts. Real Android/Firestore/Compose/device checks remain required.
```

- Source field: `limitations`

```text
The drawer now surfaces the oldest unconfirmed message for the open account/job and retries only on explicit action; this is not a general multi-conversation recovery manager or a background outbox. The local chat-intent table is capped at 200 unconfirmed rows and refuses new sends at the cap until intents are reconciled. Logout/cache purge removes private recovery rows; no post-purge deduplication guarantee.
```

- Source field: `limitations`

```text
Crash after successful intent cleanup but before UI consumes acknowledgement has no durable UI receipt. Real Room/Android/Firestore/Compose/device/offline/query/index behavior remains unverified.
```

- Source field: `limitations`

```text
Legacy nonnumeric/malformed timestamps now surface errors and require review; concurrent archival changes during paging are not a snapshot-consistent export.
```

- Source field: `limitations`

```text
Unsent keystrokes require a completed local save; saving/error UI must not be mistaken for durable delivery. This restores the current composer, not a complete browser/manager for all historical uncertain intents. Physical-device/reconnect acceptance remains required.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "L — 1–3 engineer-weeks",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 27 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-030` — Executed secure recovery

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Executed secure recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-031` — Incapacity operator lifecycle

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-019` — `NOT_STARTED` — Atomic dispute settlement

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/workerIncapacity.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Incapacity operator lifecycle works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-019 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-032` — Incapacity reference recovery

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-031` — `NOT_STARTED` — Incapacity operator lifecycle

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/workerIncapacity.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Incapacity reference recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-031 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-033` — Incapacity timer clocks

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-031` — `NOT_STARTED` — Incapacity operator lifecycle

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/workerIncapacity.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Incapacity timer clocks works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-031 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-034` — Operator backend

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-009` — `NOT_STARTED` — Manual reconciliation
- `FULL-031` — `NOT_STARTED` — Incapacity operator lifecycle

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Operator backend works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-009 (NOT_STARTED), FULL-031 (NOT_STARTED). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-035` — Operator Android workflow

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-034` — `NOT_STARTED` — Operator backend

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Operator Android workflow works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-036` — KYC payload compatibility

- **Status:** `TESTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/kycSubmission.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 4**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 5**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
KYC payload compatibility works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
kycSubmission.test.mjs:4 validation/fingerprint/age/path/Android source-wiring cases executed.
```

**Item 2**

```text
CallableContractTest.kt:2 new typed-evidence/status-injection cases written, NOT EXECUTED locally.
```

- **integration_tests:**

**Item 1**

```text
callables/kycSubmissionFlow.test.mjs:11 real compiled callable/fake-Firestore cases, including actual operator queue query, exact retry, duplicate/conflicting concurrent requests, interrupted commit and reviewer-wins race.
```

- **security_tests:**

**Item 1**

```text
Unauthenticated and foreign/URL/traversal/nested/duplicate paths rejected; caller cannot supply owner, status, review or activation fields.
```

**Item 2**

```text
Existing approved/rejected/under-review/changes-required documents remain unchanged. Missing account cannot create orphan. Transaction errors never produce success receipt.
```

**Item 3**

```text
Firestore/Storage rules unchanged; App Check runtime guard and contract parity remain enforced. Fake invocation does not itself prove live App Check or deployed rules.
```

- **test_results:**

**Item 1**

```text
Iteration8: TypeScript build and full2577/2577 backend tests pass (2201 core+376 callable), no failures/skips.
```

**Item 2**

```text
Core97.01/90.46/96.76,index50.32/63.76/53.65,whole78.55/85.88/85.88 line/branch/function coverage; not whole-system verification.
```

**Item 3**

```text
Three compiled mutations rejected queue-status drift3,age bypass2,review overwrite6; exact bytes restored.
```

**Item 4**

```text
Iteration8 final restored backend2577/2577, separate callable376/376, all248 check_* commands and live coverage-document report pass. Secret scan, syntax, compiled parity and temporary-index whitespace pass. Original342 story objects and Firestore/Storage rules unchanged. Latest Android/emulator/deployed verification not performed.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: initial Android-to-callable payload path, protected transaction and local regressions implemented; no resubmission/training completion or real Android/emulator/deployed verification claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Android compile/JVM/device and real emulator/App Check/Storage integration for these edits are unexecuted locally. No deployment/provider call.
```

- Source field: `limitations`

```text
Path validation establishes ownership-shaped references, not blob existence, identity authenticity, complete required document set or final KYC approval. Twelve-photo bound is technical, not a document-completeness policy.
```

- Source field: `limitations`

```text
A retry with newly uploaded/different photo paths is not the identical request and is refused rather than silently replacing evidence. Recovery after re-upload and reviewed/changes-required resubmission remain FULL-037/operator lifecycle work.
```

- Source field: `limitations`

```text
Legacy direct-write create rules remain narrow and unchanged; older APKs still sending the rejected DOB payload need rollout. Approval and activation remain operator/server-authoritative.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `FULL-037` — KYC changes-required resubmission

- **Status:** `TESTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-036` — `TESTING` — KYC payload compatibility

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/kycSubmission.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 4**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 5**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 6**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 7**

```text
app/src/main/java/com/example/ui/components/AccountCenterSheets.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
KYC changes-required resubmission works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
One executed Android source-wiring regression in kycSubmission.test.mjs (not Kotlin compilation).
```

**Item 2**

```text
Two new CallableContractTest.kt cases written for required revision and no arbitrary owner selector; NOT EXECUTED locally.
```

- **integration_tests:**

**Item 1**

```text
12 actual compiled correction/state callable tests against existing FakeFirestore: state/auth/queue/history/retry/stale/closed/foreign/schema/age/path/concurrent/interrupted/review-race/bounds/missing rows.
```

**Item 2**

```text
Two real-Firestore handler duplicate/conflicting race tests written in handlers.emulator.mjs; NOT EXECUTED locally.
```

- **security_tests:**

**Item 1**

```text
Auth-derived owner; strict evidence schema, server age and owner-private path checks; exact revision transaction; closed/reviewed states refuse. No client rules broadened.
```

**Item 2**

```text
Atomic in-document review receipt and evidence replacement; failed update leaves original row; exact retry performs no write. History malformed/technical-bound checks fail closed.
```

**Item 3**

```text
One Firestore-rules test for owner history forgery/erasure and stranger/anonymous reads written, NOT EXECUTED locally. App Check runtime configuration is not deployed verification.
```

- **test_results:**

**Item 1**

```text
Iteration9 build and2590/2590 backend tests pass (2202 core+388 callable), separate388/388 callable subset; no failures/skips.13 new Node cases.
```

**Item 2**

```text
Coverage line/branch/function: core96.68/90.46/96.48,index50.40/64.17/54.04,whole78.61/85.92/85.98; core does not execute KYC persistence.
```

**Item 3**

```text
Compiled mutations rejected stale-revision bypass1, closed-state bypass1, history omission3; exact bytes restored. Final gates recorded in progress report.
```

**Item 4**

```text
Final restored2590/2590 backend and388/388 callable subset pass;248 locally runnable check_* commands, separate live coverage-doc, secret/syntax/parity/preservation/temp-index whitespace pass. Real lint report gate unrun without Gradle artifact; original342 stories and rules unchanged.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: versioned owner correction and Android caller source implemented with local backend regressions; real Android/emulator/Storage/operator/lifecycle verification remains open.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No Java/Android SDK/emulator/device/deployed verification locally; two Kotlin, two emulator-race and one rules test written/unrun. Fake transactions do not prove real Firestore concurrency.
```

- Source field: `limitations`

```text
Path shape does not establish blob existence/authentic identity/complete required document set. Real operator/Android/Storage/App-Check and parent account-rights/retention execution remain unverified.
```

- Source field: `limitations`

```text
32-receipt cap is technical; reaching it needs operator assistance, never silent history erasure. Firestore document-size failure must remain unconfirmed, not success.
```

- Source field: `limitations`

```text
Android does not persist a replayable pending request across process death. A failed response is unconfirmed; current pending state prevents reupload replacement. No rejection reopening, training completion or activation granted.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 7 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `FULL-038` — Authoritative training

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-037` — `TESTING` — KYC changes-required resubmission

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
app/src/main/java/com/example/data/remote/WorkerTrainingStatus.kt
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 4**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 5**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 6**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 7**

```text
app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt
```

**Item 8**

```text
app/src/main/java/com/example/ui/screens/MainScreen.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Authoritative training works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
WorkerTrainingStatusTest.kt:3 parsing/evidence cases; CallableContractTest.kt:1 owner/read-only contract; WorkerPrivilegeGrantN6Test.kt:2 new completion/revocation cases. All WRITTEN NOT EXECUTED locally.
```

**Item 2**

```text
Prior unsafe offline cached-training assertions strengthened to deny unknown training; existing no-local-writer count/placement test retained and strengthened with server/owner/latest-response checks.
```

- **integration_tests:**

**Item 1**

```text
trainingAuthorityFlow.test.mjs:8 actual compiled read-only callable/fake-Firestore cases +1 Android source-wiring regression, executed.
```

**Item 2**

```text
TrainingAuthorityComposeTest.kt:2 new local-vs-server completion UI cases; handlers.emulator.mjs:1 real-Firestore readback case. WRITTEN NOT EXECUTED locally.
```

- **security_tests:**

**Item 1**

```text
Authentication before reads; no arbitrary account selection or client completion evidence; only owner protected status returned, no notes/profile fallback. Missing/malformed/error/repeated/concurrent/revoked states safe and no writes.
```

**Item 2**

```text
Unknown/failed Android training lookup denies local training grant; account/latest-response checks prevent delayed response attribution. Source/contract tests do not prove async Android execution.
```

**Item 3**

```text
Existing owner training-write-denial rules unchanged; no rule expansion, activation, financial or provider change.
```

- **test_results:**

**Item 1**

```text
Iteration10 TypeScript build and2599/2599 backend tests pass (2202 core+397 callable), separate397/397 callable subset, no failures/skips.9 new Node cases; all9 targeted failed before implementation.
```

**Item 2**

```text
Coverage line/branch/function: core96.68/90.46/96.48,index50.45/64.51/54.17,whole78.62/85.95/85.99. Three compiled mutations rejected auth bypass1/foreign record4/completion coercion1; exact bytes restored.
```

**Item 3**

```text
Final restored2599/2599 backend and397/397 callable subset, core floor, all248 runnable check_* commands, live coverage-doc, secret/syntax/parity/preservation/temp-index whitespace pass. Real lint artifact gate unrun. Original342 stories/rules and requirement prefix preserved; no Android/emulator execution or readiness upgrade.
```

**Item 4**

```text
2026-11-24 isolated recovery snapshot (source-only): Functions build, lint, and freshness checks passed; the selected 12-file callable suite passed 119/119, and KYC vocabulary plus secret-scan checks passed. The full Functions suite first exposed one stale static assertion: the test expected the removed source expression `trainingCompleted = trainingStatus == WorkerTrainingStatus.COMPLETED`, while the current FirebaseService expression is `trainingCompleted = trainingState.status == WorkerTrainingStatus.COMPLETED`. Updated only the test expectation to match the current fail-closed server-state implementation; rerun `npm test` passed 3,051/3,051. This was a Node/Functions test on an isolated copy of the dirty source tree, not Kotlin compilation, Android/JVM/device, Firestore-emulator, provider, deployed-service, or worker-activation evidence. FULL-038 remains IMPLEMENTING; trusted training evidence/completion criteria remain open.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: safe server-status readback and removal of false local completion delivered; authoritative training completion workflow and connected verification still unfinished.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
IMPLEMENTING only. No connected authoritative curriculum/version/assets, duration/attendance/assessment validation, operator certification/completion writer or completion evidence/provenance delivered.
```

- Source field: `limitations`

```text
Eight new Kotlin and1 emulator case written/unrun locally; no Java/SDK/device/deployed App Check or real integration execution. Fake/source coverage is not Android concurrency or live backend verification.
```

- Source field: `limitations`

```text
Canonical protected status readback is a point-in-time observation, not proof of programme duration/evidence or a continuous listener. Existing backend activation prerequisite read/write concurrency and KYC/activation local caching remain outside this slice.
```

- Source field: `limitations`

```text
New endpoint must deploy before client rollout or training stays unconfirmed. No deployment/provider/commit/push performed; no completion/activation policy invented.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-037 (TESTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 8 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
Training delivery, assessment and operator time are not priced; no curriculum/service/cohort is approved by this inventory.
```

---

### `FULL-039` — Client-write security audit

- **Status:** `IMPLEMENTING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-036` — `TESTING` — KYC payload compatibility

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
firestore.rules
```

**Item 2**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 3**

```text
functions/test/providerClientBoundary.test.mjs
```

**Item 4**

```text
rules-test/firestore.rules.test.mjs
```

**Item 5**

```text
docs/security/CLIENT_WRITE_AUDIT.md
```

**Item 6**

```text
functions/test/quoteClientBoundary.test.mjs
```

**Item 7**

```text
functions/test/rulesCollectionRoleMatrix.test.mjs
```

**Item 8**

```text
functions/test/identityDecisionClientBoundary.test.mjs
```

**Item 9**

```text
scripts/check_kyc_vocabulary.mjs
```

**Item 10**

```text
app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt
```

**Item 11**

```text
functions/test/identityLegacyClientBoundary.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Client-write security audit works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Six Node source-contract regressions: initial0pass6fail, implementation6/6pass. These are source checks, not rules execution.
```

**Item 2**

```text
Four new quote SOURCE-contract cases: baseline1pass3fail, final4pass; no Firestore evaluator or Kotlin runtime claimed. Covers update/delete denial, existing read/create gates and negative emulator-fixture alignment.
```

**Item 3**

```text
Iteration17 adds5 SOURCE cases to quoteClientBoundary: expanded baseline4pass5fail ->9pass. Checks actual schema invocation/allowlist, explicit pending/zero response, id binding, safe numeric representation and optional metadata types. No rules interpreter/evaluation claimed.
```

**Item 4**

```text
Iteration18 identityDecisionClientBoundary6 SOURCE tests:2pass4fail baseline ->6pass; vocabulary guard16 selftests. Not rules/Kotlin execution.
```

**Item 5**

```text
Iteration19 adds4 identityLegacyClientBoundary SOURCE contracts:2pass2fail baseline ->4pass; unchanged read/live-callable controls. Not Kotlin or rules execution.
```

- **integration_tests:**

**Item 1**

```text
Six new real Firestore actor-matrix rules cases WRITTEN NOT RUN locally, including owner/legacy-admin/all7 role-scoped admin claims, privileged create/update/remove/replace, delete, cross-owner, id spoof and anonymous writes, with ordinary owner edit/create positive controls.
```

**Item 2**

```text
Three new quote actor-matrix/control rules cases WRITTEN NOT RUN locally; strengthens2 prior unsafe admin-update/fresh-author-delete success assertions to denial. Legacy/empty-role/all7 role-admin updates, arbitrary term/job/worker/status/stamp patches, pending/accepted deletion for all actor classes and read/create success controls.
```

**Item 3**

```text
Iteration17 adds3 real rules cases WRITTEN NOT RUN locally: pre-decided/missing/malformed statuses and nonzero response refusal; unknown authority fields/id injection for worker and privileged own-worker controls; invalid numeric/display/time values with minimal, optional-metadata/stamped and fractional-rate positive controls.
```

**Item 4**

```text
Iteration18 adds3 real-rules actor/read/server-control cases WRITTEN NOT RUN; legacy/all7 role claims cannot submit/certify/rewrite/delete KYC/training directly, owner/reviewer reads remain;4 stale direct admin/owner success expectations changed to denial. Rules-disabled controls are not callable authorization/erasure evidence.
```

**Item 5**

```text
Iteration19 adds2 real-rules actor/read/server-control cases WRITTEN NOT RUN: nested verification create/update/replace/delete denied for anon/owner/stranger/legacy/all7 roles, unchanged owner/reviewer-only reads and surviving document checked. Existing Kotlin invariant updated, unrun locally.
```

- **security_tests:**

**Item 1**

```text
Replaced obsolete success expectations for direct admin reputation writes and fresh-owner provider deletion with refusal assertions; legitimate own catalogue payload remains allowed.
```

**Item 2**

```text
No client permission broadened. Actual rules evaluation and Android runtime still require execution.
```

**Item 3**

```text
Rules-source mutation probes reintroduced admin update and fresh-author deletion separately:1 failure each, exact original bytes restored. Query/create/read and every other collection rule preserved byte-for-byte; source tests are not emulator evidence.
```

**Item 4**

```text
Iteration17 six separate rules-SOURCE mutations (unwire schema, remove PENDING, remove id binding, loosen integral minor total, allow authority field, allow response time) each fail1; exact bytes restored. Rules syntax check only, not compilation/emulator proof.
```

**Item 5**

```text
Iteration18 six source mutations separately reinstate reviewer create/update/delete: KYC1/2/2 failing tests, training1/1/1; original bytes exactly restored. No rules evaluation claimed.
```

**Item 6**

```text
Iteration19 four separate SOURCE probes (reviewer write grant, legacy fabricated success, legacy consent effect, repository retired-overload wiring) each fail1; exact original bytes restored.
```

**Item 7**

```text
PR237 corrects nested verification read expectation: empty adminRoles is legacy full-admin per existing server/rules policy and must succeed; malformed non-list/unknown-role claims denied. No rules or SDK write-grant change.
```

- **test_results:**

**Item 1**

```text
Iteration13 full2627/2627 backend tests pass=2208 core (including6 source-contract tests)+419 callable; no failures/skips. Rules test file syntax passes; actual emulator/JVM unavailable.
```

**Item 2**

```text
Final iterations13–14 backend2640/2640,432/432 callable subset, core coverage floor, live coverage-doc and248 runnable CI guard commands pass. Secrets/syntax/isolated125-JS parity/52-file temp-index whitespace and preservation pass. Gradle compile invocation blocked before compilation by missing JAVA_HOME/java (exit1); real Android/rules/handler/device/deployed checks remain unverified. No readiness upgrade or commit/push/deploy.
```

**Item 3**

```text
Iteration16 TypeScript build PASS,2658/2658 backend=2212core+446callables,446/446 separate subset,0fail/skip. Core96.68/90.46/96.48 and90/80/90 floor unchanged. New quote4/4 SOURCE cases pass. Real rules and connected Android/deployed checks still unverified for this patch.
```

**Item 4**

```text
Iteration17 TypeScript build PASS;2663/2663 backend=2217core+446callable,0fail/skip;446/446 separate callable subset; unchanged96.68/90.46/96.48 core and90/80/90 floor. New quote source suite9/9 (5 added); real rules/Android/deployed acceptance unrun locally for this patch.
```

**Item 5**

```text
Iteration18 TypeScript build and2669/2669 backend=2223core+446callable pass0fail/skip; core floor unchanged96.68/90.46/96.48. Six identity SOURCE cases pass. Real rules/Kotlin/operator/deployed checks unrun locally; no readiness upgrade.
```

**Item 6**

```text
Iteration19 TypeScript build and2673/2673 backend=2227core+446callable pass0fail/skip; unchanged core96.68/90.46/96.48 and90/80/90 floor. Four new SOURCE cases pass. Real rules/Kotlin/operator/deployed acceptance unrun locally.
```

**Item 7**

```text
PR237 initial pull_request CI49728001917:214runnable rules pass1contradictory empty-role read expectation fails;13Storage gated. Corrected expectation plus malformed-claim denials syntax checked; actual rerun pending before merge.
```

**Item 8**

```text
PR237 final2c4ee89: all21checks green, pushCI49730064156/PRCI49730072374 plus Android49730064047/49730072362; mergedcdcf442. Prior correction rerun-pending note superseded. No device/provider acceptance or overall completion inferred.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: provider/quote/KYC/training boundaries and unused identity-write routes narrowed; real rules/Kotlin/operator/deployed checks, historical data, guarantor receipt validation, training completion writer, canonical quote workflow and remaining sinks open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
IMPLEMENTING: provider and quote create/update/delete boundaries narrowed; quote read-role policy, authoritative creation/selection/block-consent/provenance, historical records and other direct-write/dynamic/Storage/job/dispute/admin/identity/recovery/cache sinks remain unfinished.
```

- Source field: `limitations`

```text
No real Firestore rules/Android/device execution locally. New rules must not deploy until tested. Updated Android payload must precede rules restriction; old APK provider sync including isVerifiedResident will be refused.
```

- Source field: `limitations`

```text
Historical forged badges/reputation and current UI trust in old records are not reconciled. No new verification writer or catalogue operator mutation endpoint invented.
```

- Source field: `limitations`

```text
Client provider deletion intentionally retired in favor of server account erasure, whose financial/privacy blockers are separately unfinished. No deployment/provider/commit/push.
```

- Source field: `limitations`

```text
No connected quote submission/acceptance/rejection/withdrawal workflow certified. Existing local success notification copy/Room price and assignment are not canonical server agreement; FULL-024 remains NOT_STARTED. Denying client mutation does not reconcile historical altered/deleted quotes or implement an operator endpoint.
```

- Source field: `limitations`

```text
Quote create schema is a client proposal, not canonical acceptance or price arithmetic. It does not prove rate*hours equals total, stamp/time provenance, actual limits/product eligibility, duplicate/idempotency, pause/block consent, server receipt or reconciliation of historical pre-decided documents. New schema intentionally refuses old nonconforming create payloads after rollout; real rules/operator compatibility must precede deployment.
```

- Source field: `limitations`

```text
KYC/training boundaries deny clients, not complete workflows. No production training completion writer exists; FULL-038 approved programme/evidence/operator flow unfinished. Manual client certification/direct erasure intentionally refused; preserve server erasure/hold gates and review compatibility before rollout. Historical decisions and other direct-write sinks/read policies remain open.
```

- Source field: `limitations`

```text
Unused nested verification writes denied, but historical records/erasure inventory not reconciled. Retired guarantor direct overload intentionally returns false; no live caller found. Live typed callable and repository untouched, including existing response defaults: canonical receipt/idempotency validation remains open, not certified by this retirement.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 11 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-040` — Dispute callable boundary

- **Status:** `IMPLEMENTING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-019` — `NOT_STARTED` — Atomic dispute settlement
- `FULL-039` — `IMPLEMENTING` — Client-write security audit

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
firestore.rules
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 4**

```text
app/src/main/java/com/example/data/remote/DisputeFilingReceipt.kt
```

**Item 5**

```text
app/src/main/java/com/example/data/remote/SafetyOutcomes.kt
```

**Item 6**

```text
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
```

**Item 7**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Item 8**

```text
app/src/main/java/com/example/ui/screens/MainScreen.kt
```

**Item 9**

```text
functions/test/callables/disputeClientBoundaryFlow.test.mjs
```

**Item 10**

```text
rules-test/firestore.rules.test.mjs
```

**Item 11**

```text
functions/test/handlers.emulator.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Dispute callable boundary works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Three DisputeFilingReceiptTest Kotlin cases WRITTEN NOT RUN locally; prior PendingActionDrainTest mirror-success expectation strengthened to preservation/no-replay/dead-letter behavior, also unrun.
```

- **integration_tests:**

**Item 1**

```text
Nine executed compiled callable/fake-Firestore cases plus4 source-contract checks. Initial12-case red baseline5pass7fail; later malformed-party regression0pass1fail; expanded13/13pass. Fake competing-commit test forces deterministic interference, not a real parallel scheduler.
```

**Item 2**

```text
Two new real Firestore handler tests for response loss and request-authority injection, two existing receipt tests strengthened. Two new rules actor-matrix cases; legacy direct-write success expectations strengthened to denials. All latest real rules/emulator cases WRITTEN NOT RUN locally.
```

- **security_tests:**

**Item 1**

```text
Auth/party checks, strict selector/authority schema, noncoerced stored party ids, canonical server parties, lock duplicate/changed-party/interrupted/lost-response behavior and source wiring tested. Compiled mutations rejected request injection1/unbound respondent2/stored-party bypass1 cases, exact restoration.
```

**Item 2**

```text
Client decision/status/notification fabrication and legacy retry producer/consumer retired. Read-only party access retained in rules matrix positive controls. No permission broadening.
```

- **test_results:**

**Item 1**

```text
Latest backend2640/2640 passes=2208 core (including6 provider source-contract cases)+432 callable (including9 new filing runtime and4 source-contract cases), no failures/skips. TypeScript build passes.
```

**Item 2**

```text
Coverage line/branch/function: core96.68/90.46/96.48,index51.48/65.85/55.34,whole78.98/85.97/86.18; index15273/38494 compiled lines. Source coverage is not Android/rules execution.
```

**Item 3**

```text
Final iterations13–14 backend2640/2640,432/432 callable subset, core coverage floor, live coverage-doc and248 runnable CI guard commands pass. Secrets/syntax/isolated125-JS parity/52-file temp-index whitespace and preservation pass. Gradle compile invocation blocked before compilation by missing JAVA_HOME/java (exit1); real Android/rules/handler/device/deployed checks remain unverified. No readiness upgrade or commit/push/deploy.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: server-first client filing and deny-direct-mutation boundary delivered with bound receipts and safe legacy replay retirement; FULL-019 financial serialization, real integration and historical recovery remain open.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
IMPLEMENTING only: this closes direct-client mutation paths in the working tree, not FULL-019 atomic dispute/financial settlement. Filing lock does not itself prove payout/freeze serialization. No new financial effects or policy invented.
```

- Source field: `limitations`

```text
No local Java/SDK/real Firestore rules/Android runtime/device/deployed verification. Three new Kotlin cases and strengthened queue case unrun. Backend receipt must roll out before new client; client migration/replay retirement before rule restrictions. Old APK mirrors will be denied, intentionally.
```

- Source field: `limitations`

```text
Unknown filing response can leave a durable case with no returned id and missing best-effort respondent notice; check existing cases before retrying. No request-id recovery/outbox, full server case readback, historical queue reconciliation or evidence intake delivered.
```

- Source field: `limitations`

```text
Server-confirmed case may fail local caching (success still reflects server receipt); local cache reconciliation is unfinished. Local deadlines/evidence/operator full lifecycle display still open. No deployment/provider/commit/push.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 11 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-041` — Authentication audit

- **Status:** `NOT_STARTED`
- **Priority:** `P0`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-030` — `NOT_STARTED` — Executed secure recovery
- `FULL-039` — `IMPLEMENTING` — Client-write security audit

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Authentication audit works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-030 (NOT_STARTED), FULL-039 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-042` — Complete data export

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-029` — `IMPLEMENTING` — Reliable chat and pagination

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/dataRights.ts
```

**Item 2**

```text
functions/src/subjectExport.ts
```

**Item 3**

```text
functions/src/index.ts
```

**Item 4**

```text
functions/test/subjectExport.test.mjs
```

**Item 5**

```text
functions/test/callables/subjectExportFlow.test.mjs
```

**Item 6**

```text
functions/test/handlers.emulator.mjs
```

**Item 7**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 8**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Complete data export works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
10 direct compiled collector tests over FakeFirestore: old caps, modern/legacy/foreign finance, nested chat, duplicate IDs, deleted cursor/exact page EOF, record/query/UTF8 byte bounds, unavailable page, manifest and malformed projected values.
```

- **integration_tests:**

**Item 1**

```text
16 compiled production-callable FakeFirestore tests cover gates, independent verification, metadata/audit, interrupted response retry, explicit/stale/foreign acknowledgement, concurrency, cancellation and role revocation, mandatory audit rollback/recovery, duplicate requests and terminal operator controls.
```

**Item 2**

```text
Existing real Firestore handler case expanded with205messages, current/foreign payout and refund, actual cursor paging and explicit acknowledgement/retry; written and syntax checked, awaits CI execution.
```

- **security_tests:**

**Item 1**

```text
No client subject/job list, provider contact, financial state mutation, expanded rules, provider response/phone disclosure, third-party guarantor identifier or copied export artifact. New audit-failure cases exercise both metadata and acknowledgement rollback.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and2741/2741backend=2251core+490callable pass0fail/skip;26new cases. Core coverage96.68/90.65/96.45; entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Gates/pins increased, not relaxed. Android and changed real-emulator CI pending.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: bounded non-silent listed-query export and recoverable audited preparation/explicit receipt acknowledgement connected;2741backend pass. Full inventory, real emulator/Android/runtime/support workflow and retention/deletion acceptance remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Independent fail-closed safety slice; FULL-029/FULL-042 dependency completion is not inferred. Both stories remain IMPLEMENTING and overall NOT READY.
```

- Source field: `limitations`

```text
Not a complete account inventory: manifest names identity/training, agreements/reviews/safety/operator records, blob contents, historical assignment paths and other unlisted fields requiring operator review.
```

- Source field: `limitations`

```text
No database-wide snapshot, immutable saved export or asynchronous oversized-artifact delivery. Concurrent data changes produce a newly audited receipt; latest explicit acknowledgement only. Owner acknowledgement does not prove file storage, reading or fulfilment of omitted categories.
```

- Source field: `limitations`

```text
No device/offline/support-assisted delivery acceptance or approved retention-period change; legal policy and deletion-discovery/financial blockers remain separate.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-029 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 8 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-043` — Recoverable export delivery

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-042` — `IMPLEMENTING` — Complete data export

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/src/subjectExport.ts
```

**Item 3**

```text
functions/test/subjectExport.test.mjs
```

**Item 4**

```text
functions/test/callables/subjectExportFlow.test.mjs
```

**Item 5**

```text
functions/test/handlers.emulator.mjs
```

**Item 6**

```text
app/src/main/java/com/example/data/remote/CallableContracts.kt
```

**Item 7**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Recoverable export delivery works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
10 direct compiled collector tests over FakeFirestore: old caps, modern/legacy/foreign finance, nested chat, duplicate IDs, deleted cursor/exact page EOF, record/query/UTF8 byte bounds, unavailable page, manifest and malformed projected values.
```

- **integration_tests:**

**Item 1**

```text
16 compiled production-callable FakeFirestore tests cover gates, independent verification, metadata/audit, interrupted response retry, explicit/stale/foreign acknowledgement, concurrency, cancellation and role revocation, mandatory audit rollback/recovery, duplicate requests and terminal operator controls.
```

**Item 2**

```text
Existing real Firestore handler case expanded with205messages, current/foreign payout and refund, actual cursor paging and explicit acknowledgement/retry; written and syntax checked, awaits CI execution.
```

- **security_tests:**

**Item 1**

```text
No client subject/job list, provider contact, financial state mutation, expanded rules, provider response/phone disclosure, third-party guarantor identifier or copied export artifact. New audit-failure cases exercise both metadata and acknowledgement rollback.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and2741/2741backend=2251core+490callable pass0fail/skip;26new cases. Core coverage96.68/90.65/96.45; entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Gates/pins increased, not relaxed. Android and changed real-emulator CI pending.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: bounded non-silent listed-query export and recoverable audited preparation/explicit receipt acknowledgement connected;2741backend pass. Full inventory, real emulator/Android/runtime/support workflow and retention/deletion acceptance remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Independent fail-closed safety slice; FULL-029/FULL-042 dependency completion is not inferred. Both stories remain IMPLEMENTING and overall NOT READY.
```

- Source field: `limitations`

```text
Not a complete account inventory: manifest names identity/training, agreements/reviews/safety/operator records, blob contents, historical assignment paths and other unlisted fields requiring operator review.
```

- Source field: `limitations`

```text
No database-wide snapshot, immutable saved export or asynchronous oversized-artifact delivery. Concurrent data changes produce a newly audited receipt; latest explicit acknowledgement only. Owner acknowledgement does not prove file storage, reading or fulfilment of omitted categories.
```

- Source field: `limitations`

```text
No device/offline/support-assisted delivery acceptance or approved retention-period change; legal policy and deletion-discovery/financial blockers remain separate.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-042 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 7 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-044` — Deletion blockers

- **Status:** `IMPLEMENTING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-019` — `NOT_STARTED` — Atomic dispute settlement
- `FULL-039` — `IMPLEMENTING` — Client-write security audit

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/accountDeletion.ts
```

**Item 2**

```text
functions/src/accountDeletionPayments.ts
```

**Item 3**

```text
functions/src/index.ts
```

**Item 4**

```text
functions/test/callables/accountDeletionPayments.test.mjs
```

**Item 5**

```text
functions/test/handlers.emulator.mjs
```

**Item 6**

```text
functions/src/accountDeletionRefunds.ts
```

**Item 7**

```text
functions/test/callables/accountDeletionRefunds.test.mjs
```

**Item 8**

```text
functions/src/accountDeletionJobs.ts
```

**Item 9**

```text
functions/src/matching/jobStatusVocabulary.ts
```

**Item 10**

```text
functions/test/accountDeletionJobStatus.test.mjs
```

**Item 11**

```text
functions/test/callables/accountDeletionJobs.test.mjs
```

**Item 12**

```text
functions/src/accountDeletionInvestigations.ts
```

**Item 13**

```text
functions/test/callables/accountDeletionInvestigations.test.mjs
```

**Item 14**

```text
docs/privacy/DSAR.md
```

**Item 15**

```text
docs/qa/TEST_STRATEGY.md
```

**Item 16**

```text
requirement_file.md
```

**Item 17**

```text
.github/workflows/ci.yml
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Deletion blockers works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Eight compiled-callable/fake-Firestore tests: eight direct binding fields x17 statuses;10 malformed/nonzero wallets; unrelated/missing/zero controls; payer collection with missing parent and wallet-entry evidence with absent aggregate; synchronous and asynchronous per-probe failures;8 concurrent blocked requests; auth-before-probe.
```

**Item 2**

```text
Four additional fake-Firestore callable regressions: job-linked rows without clientUid across both canonical participant roles and all ambiguous statuses; later-page transaction evidence; exact 0/50/200 EOF and 201 overflow; discovery/evidence-query failures. The focused file passes 12/12 after a fresh TypeScript build.
```

**Item 3**

```text
Six isolated compiled-helper mutations rejected: omit modern payouts, omit cashouts, omit legacy payer aliases, coerce wallet, fail open on read error, filter only PENDING/PROCESSING.
```

**Item 4**

```text
Nine refund compiled-callable/helper regressions: operator/actor-only and direct legacy rows across11status values, orphaned/corrupt locks,101st-job refund, exact200/201overflow, foreign controls, discovery/refund/lock failures,8concurrent refusals, auth-before-read and deleted cursors with later refund/lock.
```

**Item 5**

```text
Six refund-helper mutations rejected: status filter, ignore lock, first-page-only, clear on overflow, fail open on read error and discover worker instead of customer.
```

**Item 6**

```text
Three new core cases cover exact terminal strings, current13Android enum members/9cloud mapping arms and malformed/future values. Eight callable/helper cases cover both canonical participants across16active and9invalid states, controls,101st-job tail, per-role200/201limits, page failures, deleted cursor,8concurrent refusals and auth-before-discovery.
```

**Item 7**

```text
Six lifecycle mutations rejected: omit worker, legacy-active-only predicate, first-page-only, overflow clears, read-error clears and coercion of corrupt terminal evidence. Restored11target cases pass.
```

**Item 8**

```text
Eight compiled-callable/helper investigation cases: both roles across10live/invalid statuses;wallet cases across5statuses and foreign-type controls;terminal report controls;101st-row tail;exact200/201overflow;first/later/async outages;deleted cursors;8concurrent refusals and auth-before-probe.
```

**Item 9**

```text
Five isolated compiled-helper mutations rejected: omit reporter,ignore wallet case,first-page-only,overflow clears,read-error clears. Restored target cases and full2795backend suite pass.
```

- **integration_tests:**

**Item 1**

```text
Real Firestore handler table regression added: six binding fields x6 statuses, malformed wallets, exact preserved profile/payment/message evidence, no deletion audit. Executed successfully in real-Firestore CI49884157170 at68e2835;286/286handler cases pass.
```

**Item 2**

```text
Added real-Firestore handler case with101customer jobs, operator refund on last job across5statuses and orphaned lock; preserves profile/job/message/refund/lock, emits no deletion audit. Executed successfully in PR CI49888110382 at46ce4aa;287/287real-Firestore handlers pass.
```

**Item 3**

```text
Added real-Firestore lifecycle handler regression: both participant fields with current/unknown/missing states, preserves identity/job/chat and no audit, plus101st-job active worker tail. Executed in PR CI49891207807 at74d6ae0;288/288real handlers pass. Duplicate push run initially failed existing incapacity contention case12, rerun passes with no changes; failure preserved.
```

**Item 4**

```text
Added real-Firestore investigation handler case: both report roles/current+unknown+missing states and wallet case; preserves identity/job/message/report/case,no deletion audit. Executed in the full Firestore-emulator handler suite in PR #250 CI run 50474242218 (the 301-handler count pin passed).
```

**Item 5**

```text
Added a real-Firestore orphan-evidence handler regression: payer-bound momo_transactions with a missing parent across absent/PENDING/SUCCESSFUL/FAILED/UNKNOWN/NEEDS_RECONCILIATION states, plus wallet_entries with no wallet aggregate; preserves records/account and writes no deletion audit. Executed in the full Firestore-emulator handler suite in PR #250 CI run 50474242218 (the 301-handler count pin passed).
```

**Item 6**

```text
Added a real-Firestore handler regression for job-linked legacy momo_transactions without clientUid, canonical owner/assigned-worker roles and the clientId owner fallback, across absent/PENDING/SUCCESSFUL/FAILED/UNKNOWN/NEEDS_RECONCILIATION states; it preserves jobs/records/account and writes no deletion audit. The canonical-only version executed in merged PR #249 CI run 50469292238 (301/301 handler cases). The updated clientId case executed in merged PR #250 CI run 50474242218 under the 301-handler count pin.
```

- **security_tests:**

**Item 1**

```text
Authenticated UID only despite supplied uid/blockers; no payment IDs in refusal, no writes before blocked response, unauthenticated/stale auth cannot probe financial records.
```

- **test_results:**

**Item 1**

```text
Local TypeScript build and2767/2767backend tests pass;0fail/skip. Core95.78/90.68/95.34, entry54.76/68.16/60.30, whole80.64/86.06/87.44 line/branch/function. Six mutations rejected; seven target cases pass restored.
```

**Item 2**

```text
Query-limit, Firestore index and CI integrity checks pass; existing test pins increased by7unit/callable and1emulator case, no assertions or floors weakened. Real emulator/remote CI pending.
```

**Item 3**

```text
Exact published68e283554c794b5ec8045b4f93920ca40c8cd8ef: PR CI49884157170/Android49884157039 and push CI49884094331/Android49884094420 SUCCESS.286real handlers,215rules/Auth/SOS,2767backend,Android debug/JVM/lint/JaCoCo/releaseR8 and documentation/supply-chain/secrets pass. No deployment/provider/device/legal approval claim.
```

**Item 4**

```text
Local fresh TypeScript build +2776/2776backend tests(0fail/skip),9refund target tests and6refund mutations rejected/restored. Core95.78/90.68/95.34;entry54.75/68.24/60.30;whole80.67/86.11/87.46 line/branch/function. New287-handler/521-callable pins await real CI.
```

**Item 5**

```text
Exact published46ce4aa7550eb5a13e94416c05d8a5dea2decf70: PR CI49888110382/Android49888110297 and push CI49888091667/Android49888091708 SUCCESS.2776backend,287real handlers,215rules/Auth/SOS,Android debug/JVM/lint/JaCoCo/releaseR8 and documentation/supply-chain/secrets pass. No merge/deployment/provider/device/legal approval claim.
```

**Item 6**

```text
Fresh TypeScript build and2787/2787backend tests(0fail/skip) pass.11new lifecycle target cases and6rejected mutations. Initial new source-parity test expected14enum/10mapping arms; verified actual13/9 and corrected to exact full-source counts, no existing assertion weakened.
```

**Item 7**

```text
Coverage core95.78/90.68/95.35;entry54.73/68.35/60.30;whole80.70/86.16/87.48 line/branch/function. Lifecycle real emulator and new remote CI pending.
```

**Item 8**

```text
74d6ae0 PR CI49891207807/Android49891207801 and push Android49891195166 SUCCESS. PR288real handlers pass. Duplicate push CI49891195167 initially287pass1fail in preexisting concurrent incapacity case12: emulator INVALID_ARGUMENT Transaction is invalid or closed. Log preserved; one failed-job rerun pending, no assertions/source/pins weakened; initial failure not a pass.
```

**Item 9**

```text
Exact74d6ae0354b6f6851ba1ecc18a6c6f4ac715342d PR CI49891207807/Android49891207801 and push Android49891195166 SUCCESS. Push CI49891195167 attempt2 SUCCESS; initial existing incapacity contention failure retained, no determinism claim or assertion weakening. Current2787backend/288handler/215rules/Auth/SOS and Android debug/JVM/lint/JaCoCo/releaseR8/documentation/supply-chain/secrets pass.
```

**Item 10**

```text
Restored checkout Git HEAD unexpectedly3a40682 with prior74d6ae0 source represented as198tracked-file/large untracked cumulative patch; preserved all existing work. PR242 externally MERGED. No broad staging/reset/commit/push or new remote CI performed.
```

**Item 11**

```text
Installed locked functions dependencies after initial missing tsc. Fresh TypeScript build+2795/2795backend(0fail/skip),8investigation target cases,5rejected mutations. Core95.78/90.68/95.35;entry54.74/68.35/60.30;whole80.72/86.20/87.50 line/branch/function. Local guards pending; no production/provider/Android acceptance claim.
```

**Item 12**

```text
Safely reconciled restored Git HEAD/index to fetched existing active remote74d6ae0 using mixed reset after verifying no staged edits/index backup. SHA256manifest proves all1183preexisting file contents/missing paths unchanged;75generated coverage deletions preserved/excluded. All255local documentation/safety commands,coverage gate/transparency,story/suite/query/index/CI-integrity/secrets pass. New remote CI pending.
```

**Item 13**

```text
ab8623d PR CI49987849958/Android49987849933 and push Android49987802485 SUCCESS;289real handlers pass. Duplicate push CI49987801718 failed existing same-party incapacity race288/289(expected2already-exists refusals,got1);log preserved. No rerun-as-fix. Added narrowly bounded exact closed-query-read restart with5core+3callable cases,all2803backend pass;new injected real transaction case unrun. No commit/timeout retry,authorization rechecked,atomic evidence/freeze/audit preserved.
```

**Item 14**

```text
Published f2da1b276dc1f22a2b676692d9657d584fa9fa10 PR243: CI49989560890/Android49989560750 and push CI49989553305/Android49989553325 all SUCCESS(first attempts at this head).2803backend/290real handlers(investigation+injected read recovery+unchanged races)/215rules/Auth/SOS/Android debug JVM lint JaCoCo releaseR8/docs supplychain secrets pass. Prior failed heads retained,not universal concurrency/provider acceptance.
```

**Item 15**

```text
Current FULL-044 follow-up after merged PR #250: TypeScript build/freshness pass; focused accountDeletionPayments tests 12/12 and full functions npm test 2902/2902 pass (0 fail/skip). The bounded jobId scan recognizes the known legacy clientId owner fallback only when postedByUid is absent/empty or malformed; a different non-empty string canonical owner is not overridden. PR #250 merged at 641a8138378b6e2a4cdca3cc3d0ff90f48679b74. Final-head CI run 50474242218 passed the backend tests and Firestore-emulator handler suite, including the updated clientId and orphan-evidence cases under the 301-handler count pin; Android run 50474242220 passed. No human review was recorded before the user-requested merge. No story status, balance, quarantine, payout or cashout state changed; FULL-044 remains IMPLEMENTING and R04/condition 6/VC-05 remain open.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
IMPLEMENTING: investigation and deletion guards remain partial. Merged PR #249 added bounded discovery of legacy job-linked momo_transactions missing clientUid through canonical postedByUid/assignedProviderUid; its real-Firestore handler regression executed in CI run 50469292238 (301/301 handler cases). Merged PR #250 adds the known clientId owner fallback only when postedByUid is absent/empty or malformed, with a conflicting non-empty string canonical owner taking precedence. TypeScript build, focused payment tests 12/12 and full backend 2902/2902 pass locally; final-head CI run 50474242218 passed backend and Firestore-emulator handler tests, including the updated clientId and orphan-evidence cases under the 301-handler count pin. Android run 50474242220 passed compile/unit and release checks. No human review was recorded before the user-requested merge. No product story completion or financial enablement; R04 condition 6/VC-05, VC-08, FULL-019/FULL-039 dependencies, authoritative clearance, missing-parent/ambiguous historical inventory, deletion/write fencing and resumable FULL-045 remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

- Source field: `limitations`

```text
Direct payer-bound collections and UID-bound wallet-ledger rows are covered even without parent/aggregate. Job-linked momo_transactions without clientUid are covered only while a parent job survives and matches canonical postedByUid/assignedProviderUid, or the legacy clientId owner fallback when postedByUid is absent/empty/malformed; unbound collections with missing parents, ambiguous worker/catalogue aliases and former assignments, worker/split-settlement obligations, missing-parent refunds without direct attribution and non-wallet investigation subjects still need discovery/eligibility coverage.
```

- Source field: `limitations`

```text
No authoritative outbound reconciliation/clearance workflow exists yet; historical successful-looking/failed-looking rows are not safe to clear automatically or delete as a bypass.
```

- Source field: `limitations`

```text
No concurrent-write/deletion fence, full inventory, resumable erasure or mandatory durable deletion audit added. Client job-list/purge caps and moderation-hold gaps remain FULL-045 work. FULL-019/FULL-039 dependencies not completed.
```

- Source field: `limitations`

```text
Refund discovery is not an atomic snapshot or deletion/write fence. Beyond200customer jobs the synchronous eligibility check fails closed; support-assisted clearance remains unimplemented. Actual erasure still has caller-supplied job/purge caps.
```

- Source field: `limitations`

```text
Lifecycle eligibility is canonical current-participant scoped, not all historical/former assignments. Max200rows per role is a synchronous review budget, not erasure scope. Terminal job labels do not discharge finance/dispute/investigation obligations.
```

- Source field: `limitations`

```text
Duplicate push74d6ae0 emulator run initially failed concurrent incapacity filings with invalid/closed transaction; independent PR run and failed-job rerun pass unchanged. Existing contention/emulator robustness remains follow-up, not a deterministic/full acceptance claim.
```

- Source field: `limitations`

```text
Investigation check covers current reports and exact wallet subjects only, not non-wallet reconciliation-case subject resolution,all legal/safety holds or historical participants. Direct payer/ledger eligibility does not resolve investigation cases. No closure/assisted clearance or deletion/write fence added.
```

- Source field: `limitations`

```text
Restored checkout originally had base HEAD with cumulative uncommitted patch; safely reconciled HEAD/index only to actual active remote74d6ae0,all1183file contents/missing paths verified unchanged. Publish only new delta;75generated coverage deletions excluded.
```

- Source field: `limitations`

```text
Incapacity query-read recovery is max3 exact pre-write closed-transaction restarts only,not arbitrary retry or complete concurrency acceptance. Existing emulator races unchanged;new real injected-read execution pending.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-019 (NOT_STARTED), FULL-039 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "L — 1–3 engineer-weeks",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 17 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-045` — Server-discovered deletion

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-044` — `IMPLEMENTING` — Deletion blockers

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Server-discovered deletion works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-044 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-046` — Retention starvation

- **Status:** `IMPLEMENTING`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- None recorded in the canonical PRD.

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/test/callables/retentionProgressFlow.test.mjs
```

**Item 3**

```text
functions/test/handlers/retentionProgress.emulator.mjs
```

**Item 4**

```text
functions/test/support/fakeFirestore.mjs
```

**Item 5**

```text
firestore.indexes.json
```

**Item 6**

```text
rules-test/firestore.rules.test.mjs
```

**Item 7**

```text
docs/privacy/RETENTION.md
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Retention starvation works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
14 compiled-schedule/fake-Firestore cases: held/already-minimised prefixes, wrap/released hold, timestamp/path ties, missing purged boundary, interrupted write/checkpoint outage, malformed state, stale absent/existing versions, backdated inserts, failed hold lookup and combined disjunction bound. Initial9-case baseline0pass9fail; final14pass.
```

- **integration_tests:**

**Item 1**

```text
2 real-Firestore handler cases and1 checkpoint client-denial rules case written, syntax checked, NOT RUN locally. New collection-group/dispute indexes are configuration only; deployment/index readiness unverified.
```

**Item 2**

```text
PR237: all14 assembled retention regression cases now apply installed Firestore SDK document validation at the report add boundary. Baseline0pass14fail ->fixed14pass; success must omit error and interruption/checkpoint failures retain error strings.
```

- **security_tests:**

**Item 1**

```text
Server-only checkpoint collection remains denied by existing default rules; test covers anonymous/owner/worker/admin read/create/update/delete (written, unrun). Invalid schema/policy/cross-category cursor refuses before changes; no contents copied to progress or reports.
```

**Item 2**

```text
Compiled probes: no cursor8fail, no checkpointCAS2fail, ignore blank-field check1fail, ignore disjunction bound1fail. Exact bytes restored.
```

- **test_results:**

**Item 1**

```text
TypeScript build PASS;2654/2654 backend tests,446/446 separate callable subset,0fail/skip. Core coverage unchanged96.68/90.46/96.48 (line/branch/function), floor90/80/90 unchanged. New14 schedule/fake cases pass; mutation probes restored.
```

**Item 2**

```text
PR237 initial pull_request CI49728001917:279handler pass2retention failures, caused by categories.0.error undefined. Fixed locally14/14; real emulator rerun pending before authorized merge.
```

**Item 3**

```text
PR237 final2c4ee89: all21checks green, pushCI49730064156/PRCI49730072374 plus Android49730064047/49730072362; mergedcdcf442. Prior correction rerun-pending note superseded. No device/provider acceptance or overall completion inferred.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Local compiled/fake regression evidence only; real checkpoint rules/query/index, failure recovery and deployed scheduler acceptance remain unverified. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
IMPLEMENTING, not complete/external: no local JVM/emulator execution or deployed index/scheduler/throughput proof.
```

- Source field: `limitations`

```text
Finite scan cycles eventually revisit held/backdated rows; no time-bound retention SLO under unlimited backlog/insertion or persistent failures. Undated/non-numeric timestamp/index coverage remains outside this query.
```

- Source field: `limitations`

```text
Checkpoint CAS is not a lease and does not serialize erasure against a new dispute or concurrent source-document change; duplicate schedules can repeat page actions. Existing audit-log/delete atomicity, same-path recreation and hold TOCTOU gaps are not fixed.
```

- Source field: `limitations`

```text
One bounded server-only metadata row per category can hold a document path (including phone-keyed OTP boundary); path cleared at wrap. Legal category unification/retention approval FULL-047 remains BLOCKED; no new legal period chosen.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for full acceptance until the named external decision/evidence exists. Read-only review and isolated fake tests may proceed; do not perform external actions.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 7 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-047` — Single retention policy

- **Status:** `BLOCKED`
- **Priority:** `P1`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-045` — `NOT_STARTED` — Server-discovered deletion
- `FULL-046` — `IMPLEMENTING` — Retention starvation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/retention.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Single retention policy works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `blocker`

```text
Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.
```

- Source field: `limitations`

```text
Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-045 (NOT_STARTED), FULL-046 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-048` — Meaningful Android instrumentation

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-024` — `IMPLEMENTING` — Job synchronization
- `FULL-029` — `IMPLEMENTING` — Reliable chat and pagination
- `FULL-035` — `NOT_STARTED` — Operator Android workflow
- `FULL-038` — `IMPLEMENTING` — Authoritative training

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
app/src/androidTest/java/com/example/ExampleInstrumentedTest.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Meaningful Android instrumentation works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 1 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-049` — Cross-system lifecycle integration

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-007` — `BLOCKED` — Real MoMo verification
- `FULL-018` — `BLOCKED` — Material advances
- `FULL-028` — `NOT_STARTED` — Durable notifications
- `FULL-040` — `IMPLEMENTING` — Dispute callable boundary
- `FULL-043` — `IMPLEMENTING` — Recoverable export delivery
- `FULL-045` — `NOT_STARTED` — Server-discovered deletion
- `FULL-048` — `NOT_STARTED` — Meaningful Android instrumentation

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/test/handlers.emulator.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Cross-system lifecycle integration works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-050` — Final readiness verification

- **Status:** `NOT_STARTED`
- **Priority:** `P1`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-049` — `NOT_STARTED` — Cross-system lifecycle integration
- `FULL-047` — `BLOCKED` — Single retention policy
- `FULL-041` — `NOT_STARTED` — Authentication audit

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
AGENT_STATE.md
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Final readiness verification works through the authoritative connected workflow, including authorized Android callers where applicable.
```

**Item 2**

```text
Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
```

**Item 3**

```text
Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **integration_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **security_tests:**

Unknown — not recorded in the source PRD; not inferred.

- **test_results:**

Unknown — not recorded in the source PRD; not inferred.

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Registered for implementation; no completion claimed.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
No external production verification; existing historical completion claims are not completion evidence for this story.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-051` — Settlement push must not invent escrow application

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/collectionStatusPush.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
app/src/main/java/com/example/data/remote/CollectionSettlementBus.kt
```

**Item 4**

```text
app/src/main/java/com/example/data/remote/SkillsExchangeMessagingService.kt
```

**Item 5**

```text
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Provider success without escrow application never shows funded success via polling, push text or Android adoption.
```

**Item 2**

```text
Both callable and webhook carry the exact confirmation escrow result; old server/client combinations fail closed.
```

**Item 3**

```text
Regression tests and Android compilation pass, including missing, false and malformed flags.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
functions/test/collectionStatusPush.test.mjs: 12 passing, including 2 new financial regressions.
```

**Item 2**

```text
CollectionSettlementBusTest.kt: 2 new cases added, NOT EXECUTED locally.
```

- **integration_tests:**

**Item 1**

```text
Callable and webhook adapter source wiring checked; real FCM/Android integration remains unexecuted.
```

- **security_tests:**

**Item 1**

```text
Missing/non-boolean/contradictory escrow flags cannot create funded-success payloads; old APKs receive no unsafe success push.
```

- **test_results:**

**Item 1**

```text
2026-11-24: npm --prefix functions run build passed.
```

**Item 2**

```text
2026-11-24: npm --prefix functions test: 2510 passed, 0 failed, 0 skipped; separate callable subset 341/341 passed.
```

**Item 3**

```text
Pure-core coverage gate: lines 97.05%, branches 90.29%, functions 96.63%; not whole-system coverage.
```

**Item 4**

```text
247 CI-declared guard commands and secret scan pass. Four compiled-code sabotage checks rejected; generated files restored.
```

**Item 5**

```text
docs/FULL_SYSTEM_PROGRESS.md records exact commands, limitations and per-story remaining work.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
Implementation and targeted tests pass; TESTING until Android build and cross-path integration evidence is available.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Android compilation and the 2 new JVM tests require CI/JDK/SDK; device, actual FCM and provider verification remain absent.
```

- Source field: `limitations`

```text
Push delivery remains best-effort; durable notification history/outbox is FULL-028.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `FULL-052` — Canonical job statuses must reach SMS delivery

- **Status:** `TESTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-025` — `TESTING` — Dispatch eligibility and pauses

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/messaging/notificationPolicy.ts
```

**Item 2**

```text
functions/test/messaging.policy.test.mjs
```

**Item 3**

```text
functions/test/callables/dispatchContactDelivery.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Canonical REQUESTED/QUOTED jobs with eligible live attempts can reach immediate/queued SMS delivery; assigned, closed and unknown states cannot.
```

**Item 2**

```text
Regression tests exercise the production scheduled handlers, not only the policy helper.
```

**Item 3**

```text
Relevant build, security/integration checks and Android/emulator evidence pass; any missing external checks remain explicit.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
messaging.policy.test.mjs: added canonical/local/legacy open-state and later-state refusal regression.
```

- **integration_tests:**

**Item 1**

```text
dispatchContactDelivery.test.mjs: two new production-handler/fake-transport regressions failed before the fix (zero sends), then passed for immediate REQUESTED and live queued QUOTED attempts.
```

- **security_tests:**

**Item 1**

```text
Contact gate still requires opted-in unassigned job, active nonexpired attempt and current mutually unblocked/eligible/consenting worker; no broadening of client rules.
```

- **test_results:**

**Item 1**

```text
2026-11-24: TypeScript build passes. Full backend 2549/2549; 2192 core + 357 callable/adapter cases, no failures/skips.
```

**Item 2**

```text
Reverting compiled canonical-status policy makes targeted suites fail six cases; exact compiled bytes restored.
```

**Item 3**

```text
Pure-core coverage gate 97.10/90.38/96.85 lines/branches/functions; not whole-system coverage.
```

**Item 4**

```text
Iteration6 final: restored complete suite2549/2549; separate callable/adapter subset357/357; all248 distinct current CI guard commands including required YAML differential pass. Secret scan, emulator-file syntax and temporary-index whitespace check pass; original342 story objects unchanged.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: reproduced production-wiring failure and repaired shared status policy with passing regressions. Actual emulator/Android/provider delivery remains unverified; timing gap separately open.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Fake transports are not provider/handset delivery verification. Real Firestore emulator and Android integration unexecuted locally.
```

- Source field: `limitations`

```text
Default delayed fallback cannot arrive within a default attempt: independently tracked FULL-053. The queued-positive fixture deliberately uses a still-live attempt, not the default end-to-end timing.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `FULL-053` — SMS fallback must fit the authoritative dispatch window

- **Status:** `TESTING`
- **Priority:** `P1`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-025` — `TESTING` — Dispatch eligibility and pauses
- `FULL-028` — `NOT_STARTED` — Durable notifications

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/messaging/notificationPolicy.ts
```

**Item 2**

```text
functions/src/messaging/queue.ts
```

**Item 3**

```text
functions/src/matching/dispatch.ts
```

**Item 4**

```text
functions/src/index.ts
```

**Item 5**

```text
functions/src/messaging/fallbackTiming.ts
```

**Item 6**

```text
functions/test/fallbackTiming.test.mjs
```

**Item 7**

```text
functions/test/callables/dispatchContactDelivery.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Choose and document a coherent delivery/scheduling design so fallback is usable before its authoritative acceptance deadline. Do not silently extend expired offers or create overlapping acceptance windows.
```

**Item 2**

```text
A virtual-clock connected test proves default enqueue, push acknowledgment, scheduled send and accept/expire transitions, including races and retries.
```

**Item 3**

```text
Stale/expired/cancelled/blocked/declined offers remain suppressed; no duplicate SMS or acceptance is introduced.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
fallbackTiming.test.mjs:5 executed cases for default timing, strict delay+sweep boundary, malformed timing, pinned retry/expiry/legacy queue behavior and production schedule/wiring agreement.
```

- **integration_tests:**

**Item 1**

```text
Investigation evidence only: dispatchContactDelivery.test.mjs proves an expired attempt cannot be revived by a due pending row. Positive queued fixtures use a deliberately still-live attempt.
```

**Item 2**

```text
dispatchContactDelivery.test.mjs:8 new virtual-clock production sweep/pending/acceptance cases; default uncertain-push immediate SMS and acceptance retain25000ms deadline,180000ms configured offer queues90s/sends at120s then accepts without extension. Expiry, decline, cancellation and opt-out suppress; repeated sweeps/uncertain SMS do not create new attempt/message keys.
```

- **security_tests:**

**Item 1**

```text
Required: expired attempt never reopens; a longer fallback delay must not bypass fresh eligibility, mutual blocks or consent.
```

**Item 2**

```text
Default offer never reopens. Expiry during push suppresses fallback and acceptDispatch returns deadline-exceeded. Late queued sweep drops window_elapsed; current consent/blocks still required.
```

- **test_results:**

**Item 1**

```text
2026-11-24 static trace confirms DEFAULT_FALLBACK_DELAY_MS=90000, default attempt window=25000 and every-1-minute schedules. No timing redesign implemented.
```

**Item 2**

```text
Iteration7: TypeScript build and full2562/2562 backend tests pass (2197 core +365 callable), no failures/skips.
```

**Item 3**

```text
Pure-core97.11/90.42/96.85, index50.25/63.46/53.39, whole78.50/85.79/85.80 lines/branches/functions. Coverage is not a production delivery claim.
```

**Item 4**

```text
Three compiled mutations rejected stale default queue, missing sweep budget and pinned-deadline bypass with4/1/2 failed cases respectively; exact bytes restored.
```

**Item 5**

```text
Iteration7 final restored suite2562/2562; separate callable365/365;248 current check_* guards plus live report_coverage_transparency --check-docs, secret scan, emulator-file syntax and temporary-index diff whitespace pass. Original342 historical story objects unchanged. No live scheduler/Android/provider verification or completion claim.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: deadline-aware fallback is connected and virtual-clock regressions pass; no deadline extension or stale offer revival. Actual scheduler/handset/provider behavior and broader durable notification recovery remain unverified.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Nominal one-minute sweep budget is not a scheduler SLA. A delayed sweep still fails closed; a transport can finish afterexpiry and no handset delivery guarantee is made.
```

- Source field: `limitations`

```text
Default short offers can now incur an earlier SMS after push, under unchanged opt-out/cost caps. Actual SMS latency/cost and product/device usability need authorized external verification.
```

- Source field: `limitations`

```text
No new immediate-path retry/outbox recovery was added; uncertain sends retain their existing message/idempotency key. Broader notification recovery and cross-job exclusivity remain open.
```

- Source field: `limitations`

```text
Virtual clocks/fake Firestore/transport cannot establish real transaction contention, actual deployment scheduling or Android/provider delivery. No new external verification performed.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 7 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If live sends are later approved: SMS/provider usage (where applicable), Functions/scheduled runs and Firestore notification records; no send or wallet funding is authorized here.
```

---

### `FULL-054` — Initial KYC submissions must enter the operator queue

- **Status:** `TESTING`
- **Priority:** `P1`
- **Category:** **A**

**Category rationale (provisional)**

```text
A bounded repository-only implementation/test/documentation slice can proceed without a production write, money effect, service activation, legal/policy choice, or new owner approval. Preserve the listed dependencies and fail-closed boundaries.
```

**Dependencies**

- `FULL-036` — `TESTING` — KYC payload compatibility

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/kycSubmission.ts
```

**Item 2**

```text
functions/src/index.ts
```

**Item 3**

```text
functions/test/callables/kycSubmissionFlow.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A successful initial submission is discoverable through the actual capability-gated operator queue with canonical fields.
```

**Item 2**

```text
Submitted timestamps are server-issued and caller cannot inject review/priority/status metadata.
```

**Item 3**

```text
Legacy records, review races, retries and operator/Android connected verification are covered or explicitly left open.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Shared strict submission validation and fingerprint cases execute with FULL-036.
```

- **integration_tests:**

**Item 1**

```text
Real compiled submitWorkerKyc followed by getPendingVerificationQueue against FakeFirestore returns the submitted worker. Queue-status mutation causes3 targeted failures.
```

- **security_tests:**

**Item 1**

```text
Auth-derived owner, server queue timestamp and evidence-only schema; existing review records are not rewritten; queue capability gate unchanged.
```

- **test_results:**

**Item 1**

```text
Iteration8 full2577/2577 tests pass; shared11 submission callable cases include actual queue reader. No real emulator/device verification for new code.
```

**Item 2**

```text
Iteration8 final restored backend2577/2577, separate callable376/376, all248 check_* commands and live coverage-document report pass. Secret scan, syntax, compiled parity and temporary-index whitespace pass. Original342 story objects and Firestore/Storage rules unchanged. Latest Android/emulator/deployed verification not performed.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: new writer and actual queue reader agree in compiled-handler/fake-Firestore regression; legacy migration and real operator/Android verification remain open.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
Legacy missing canonical fields are not bulk migrated or inferred approved. Safe backfill/reconciliation and actual operator UI verification remain open.
```

- Source field: `limitations`

```text
No actual deployed queue, Storage document fetch or Android workflow verification performed.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-036 (TESTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 3 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

**Item 2**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-055` — Activation prerequisites and durable grant audit must commit atomically

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **D**

**Category rationale (provisional)**

```text
The requested end state would perform or operationally enable real-money collection/escrow, refund, payout, settlement, real deployment, worker eligibility, or a live pilot. Those actions are expressly out of scope. Only inert local tests, negative guards, and documentation are permitted.
```

**Dependencies**

- `FULL-037` — `TESTING` — KYC changes-required resubmission
- `FULL-038` — `IMPLEMENTING` — Authoritative training

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/test/callables/activationPrerequisiteFlow.test.mjs
```

**Item 3**

```text
functions/test/handlers.emulator.mjs
```

**Item 4**

```text
app/src/main/java/com/example/ui/components/AdminQueueSheet.kt
```

**Item 5**

```text
app/src/main/java/com/example/data/remote/FirebaseService.kt
```

**Item 6**

```text
functions/test/callables/activationNotificationFlow.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Require existing verification.review authority for activation, user.suspend for suspension, strict request schema and authoritative exact KYC APPROVED and training COMPLETED at activation commit.
```

**Item 2**

```text
Read prerequisites and provider version, stage grant and durable audit atomically; no grant without audit; preserve concurrent provider safety updates rather than compensating over them.
```

**Item 3**

```text
Eligible already-active retry is read-only and revalidates prerequisites; duplicate/stale/interrupted/commit-response-loss behavior must not fabricate success, rollback or definite refusal.
```

**Item 4**

```text
Execute connected Firestore and Android evidence or explicitly keep verification open; notification delivery and global privileged direct-write bypasses must not be represented as solved.
```

**Item 5**

```text
New activation grant, durable audit and in-app notification persist together; failed notification persistence leaves no grant/audit; callback retries, lost responses and duplicate calls cannot duplicate/reset notifications. In-app persistence is not push delivery or handset receipt.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
14 executed Node cases:13 compiled callable/fake-Firestore activation regressions and1 Android source/receipt/copy wiring check. Source checks are not Kotlin execution.
```

**Item 2**

```text
Iteration12 activationNotificationFlow.test.mjs:8 executed real compiled callable/fake-Firestore cases for atomic staging, failed note rollback/retry, lost commit response, stable callback-retry identity, duplicate concurrency, later reactivation, precommit interruption and legacy active no-backfill.
```

- **integration_tests:**

**Item 1**

```text
Three FULL-055 real-Firestore handler tests: same-updateTime grant/audit/notification plus read-only retry preserving read state; KYC/training revocation commit ordering; real commit followed by simulated response loss and read-only retry. All WRITTEN NOT RUN locally; iteration12 adds the third and strengthens the first.
```

**Item 2**

```text
ActivationOutcomeComposeTest.kt:2 rendered message/capability cases WRITTEN NOT RUN locally.
```

- **security_tests:**

**Item 1**

```text
Exact prerequisites checked at commit, capability denial before business reads/writes, schema/path rejection, concurrent provider abort, grant/audit write failure and unknown commit response tested.
```

**Item 2**

```text
Three compiled mutations rejected by1 training-read,2 provider-version and8 detached-audit regressions; exact compiled bytes restored.
```

**Item 3**

```text
Iteration12 compiled mutations rejected detached notification3/unstable retry identity1/active-retry rewrite3 tests. Exact compiled bytes restored. Existing14 activation cases preserved, with stricter same-commit notification/allocation-failure expectations replacing obsolete postcommit behavior.
```

- **test_results:**

**Item 1**

```text
Initial definitive red baseline2 pass/7 fail; initial implementation9 pass. Expanded target14/14 pass.
```

**Item 2**

```text
Latest measured backend2613/2613 (2202 core+411 callable), no skips/failures; TypeScript build passes. Coverage core96.68/90.46/96.48,index50.66/65.35/54.70,whole78.66/85.99/86.08 line/branch/function.
```

**Item 3**

```text
Iteration12 initial red baseline4pass4fail; implementation8/8 new tests pass. Full2621/2621=2202 core+419 callable, no failures/skips. Coverage core96.68/90.46/96.48,index50.66/65.28/54.70,whole78.66/85.99/86.08 line/branch/function.
```

**Item 4**

```text
Final iteration12 restored build2621/2621 backend,419/419 callable subset, unchanged core coverage floor, all248 runnable CI check_* commands and live coverage-doc pass. Secrets/syntax/isolated125-JS parity/42-file temp-index whitespace pass. Ordinary index and unrelated prior files/stories/rules/config preserved; actual lint, Android and emulator/deployed checks remain unrun.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: callable activation grant/audit/in-app-notification atomicity and honest client outcomes implemented; real Firestore/Android execution, privileged bypasses, historical notification reconciliation and push delivery remain unverified/open.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete. Three FULL-055 emulator and two Compose cases unrun locally; no Java/SDK, real Firestore isolation, device or deployed App Check proof.
```

- Source field: `limitations`

```text
Iteration12 supersedes the postcommit notification gap for newly handled activations by atomic in-app persistence. Notification storage outage now prevents new activation. Push/handset delivery, downstream consumers, historical missing notifications and suspension notification recovery remain open; read-only active retry deliberately does not backfill.
```

- Source field: `limitations`

```text
Iteration13 FULL-039 removes privileged direct provider write/delete overrides in the working-tree rules; real rules/deployed verification remains unrun. Other prerequisite provenance/admin-write bypasses, historical forged trust data and FULL-038 programme/duration/operator completion remain unfinished.
```

- Source field: `limitations`

```text
No deploy/provider calls, fee/flag/rules change, commit or push.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
No for the full story. Only inert negative tests, local safeguards, and documentation can start; no live or money/eligibility effect.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "Not estimated for the prohibited full story; 1–3 engineer-days for allowed negative tests/guardrails only",
  "confidence": "low",
  "basis": "No estimate for implementation that could enable a prohibited live effect."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If deployed: Firestore query/write/storage and Cloud Functions/scheduler usage plus operator/support time; volume and any retention obligation are unpriced.
```

---

### `FULL-056` — Collection evidence must reject fractional decimals before numeric conversion

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/momoConfirmation.ts
```

**Item 2**

```text
functions/test/momoConfirmation.test.mjs
```

**Item 3**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Reject nonzero decimal fractional evidence before Number conversion even when conversion would match the stored whole-UGX amount.
```

**Item 2**

```text
Apply the boundary both to authenticated HTTP parser output and direct/injected adapter decisions; no successEvidenceVersion or escrow commit on invalid evidence.
```

**Item 3**

```text
Keep invalid outcomes uncertain/recoverable; a later exact authenticated response may confirm, and repeated terminal verification must not duplicate the effect.
```

**Item 4**

```text
Retain valid positive safe integer numbers, whole-decimal strings, zero-only decimal suffixes and leading-zero compatibility; reject malformed/unsafe values.
```

**Item 5**

```text
Required local regressions/build/guards pass; keep actual provider/Firestore/Android verification explicit and do not claim full collection or production readiness.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Four added executed compiled-runtime tests: baseline35pass3fail across expanded38 cases ->38pass. Tiny fractions above/below integers, safe-limit fractions and300-zero suffix case rejected; valid exact whole/zero-only strings and limits retained.
```

- **integration_tests:**

**Item 1**

```text
Injected-dependency verifyAndConfirmCollection runtime case exercises parser and direct-adapter paths: no success marker/lock on fractional evidence, later exact response recovers, repeated verification commits only once. Not real Firestore/provider/device integration.
```

- **security_tests:**

**Item 1**

```text
Three compiled-code probes restore parser-only/decision-only/both loose decimal regexes:2/2/3 failures respectively. Compiled artifact bytes restored exactly.
```

**Item 2**

```text
Refund status already uses zero-only fractional syntax; unchanged. Numeric inputs are validated as represented safe integers; original JSON numeric text cannot be reconstructed after upstream JSON parsing.
```

- **test_results:**

**Item 1**

```text
Fresh baseline build2673/2673 backend and248/248 CI-declared guards passed before edits.
```

**Item 2**

```text
Restored implementation build and2677/2677 backend=2231core+446callables pass0fail/skip; core coverage90/80/90 floor passes96.68/90.46/96.48.
```

**Item 3**

```text
Final248/248 runnable CI guards,124/124 targeted regressions,446/446 separate callable subset,125-JS isolated compiler parity,5-document coverage consistency,secret/syntax and30-path temporary-index preservation/whitespace review PASS. Whole79.04/86.09/86.31; entry51.72/67.15/56.33. Gradle exit1 before compilation: JAVA_HOME/java missing. No real provider/emulator/Android/device/deployed verification; stays TESTING.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: exact decimal validation connected at both live collection boundaries with runtime failure/recovery/duplicate evidence; real provider/Firestore/Android and overall financial contract verification remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete or externally verified. No actual provider authentication/status response, Firestore emulator, Android/device or deployed acceptance executed for this patch.
```

- Source field: `limitations`

```text
Historical evidence is not migrated or re-certified. Broader canonical state model, strict provider identity/job binding, reservation recovery, escrow eligibility, reconciliation, refunds and payouts remain separate unfinished work.
```

- Source field: `limitations`

```text
Do not enable payments or change approved fee/rounding/advance/retention policies.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 5 recorded acceptance items, 3 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

**Item 2**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---

### `FULL-057` — New collection success must carry an exact provider job reference

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **B**

**Category rationale (provisional)**

```text
The principal remaining evidence requires Android/JVM, Firebase emulator, device, or test-tool execution not available/verified in this sandbox. Assess and extend no-cost tests/source guards; do not install paid tooling or change dependencies without authorization.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/momoConfirmation.ts
```

**Item 2**

```text
functions/test/momoConfirmation.test.mjs
```

**Item 3**

```text
functions/test/callables/collectionJobReferenceFlow.test.mjs
```

**Item 4**

```text
functions/test/handlers.emulator.mjs
```

**Item 5**

```text
functions/src/index.ts
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
A new provider success missing a usable externalId cannot write success evidence or fund escrow; applies to parsed and direct adapter paths.
```

**Item 2**

```text
Require exact stored job equality without trimming/case-folding; do not silently accept malformed stored job paths. A conflicting reference requires explicit reconciliation, not automatic retry.
```

**Item 3**

```text
A later exact response may recover UNKNOWN and commit once; stale transaction revisions and competing confirmations must not overwrite newer bindings or duplicate escrow effects.
```

**Item 4**

```text
Persist the checked reference and additive check version with the success/escrow commit; do not migrate historical monetary-evidence tags into identity evidence.
```

**Item 5**

```text
Build/unit/helper regression and security probes pass; real Firestore/provider/operator/Android validation remains an explicit release gate, not a claim based on fakes.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Four added compiled-runtime tests: expanded42-case suite baseline39pass3fail ->42pass; missing/malformed provider/stored bindings, exact equality, UNKNOWN recovery, duplicate verification, mismatch hold and immutable historical version1 semantics.
```

**Item 2**

```text
Seven existing positive/stale/money/currency fixtures now include the job reference actually sent at initiation; assertions preserved, not weakened.
```

**Item 3**

```text
One SOURCE mapper contract in the helper file:4pass1fail baseline ->5pass. This pins the live raw-type boundary but does not execute the assembled callable/axios integration.
```

- **integration_tests:**

**Item 1**

```text
Four compiled orchestration + real update/commit helper tests with FakeFirestore: same-transaction provenance/escrow staging, missing/mismatched no-effect, changed payment binding abort and competing queries with explicitly serialized fake commits. Not real Firestore isolation.
```

**Item 2**

```text
Two real Firestore handler-suite cases WRITTEN NOT RUN: six competing confirmations with a single commit winner/shared updateTime; missing-reference no-effect then exact recovery/read-only retry. Provider remains injected, not actual MTN verification.
```

- **security_tests:**

**Item 1**

```text
Four compiled probes independently restore missing-reference acceptance/remove equality/remove stored binding validation/omit new provenance:3/3/1/3 tests fail. Exact compiled bytes restored.
```

**Item 2**

```text
Authenticated query still uses stored providerReferenceId; callbacks remain locator hints only. No rule widening, payment-flag, fee/rounding, SDK authorization or existing version1 consumer change.
```

**Item 3**

```text
Additional SOURCE mutation restores mapper String coercion and fails1 contract; source restored byte-for-byte. Compiled artifacts retain the intended mapper behavior.
```

- **test_results:**

**Item 1**

```text
TypeScript build and2686/2686 backend=2235core+451callable pass0fail/skip. Core90/80/90 floor passes96.68/90.49/96.48.
```

**Item 2**

```text
Pure confirmation42/42 and new helper/SOURCE5/5 pass. Emulator JS syntax passes, not execution.
```

**Item 3**

```text
Final248/248 runnable CI guards,133/133 targeted regressions,451/451 separate callable/helper subset,125-JS isolated compiler parity,5-document live coverage consistency,secret/syntax and32-path temporary-index scope/whitespace preservation PASS. Coverage core96.68/90.49/96.48,entry51.72/67.15/56.33,whole79.24/85.97/86.55. Real Firestore/provider/Android/operator checks remain unverified; no readiness upgrade.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: exact job-reference evidence enforced for new collection success through live shared confirmation; runtime/helper regressions pass. Historical identity provenance, actual provider/Firestore/Android/operator compatibility and broader financial workflows remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete/externally verified. Real provider response compatibility, Firestore isolation/handler cases, Android/operator/device and deployed acceptance unrun locally without JVM/artifacts/authorized environment.
```

- Source field: `limitations`

```text
New pending/unknown records whose provider omits externalId intentionally remain unconfirmed; do not retry collection or synthesize the missing reference. Preserve reservations until evidence/reconciliation.
```

- Source field: `limitations`

```text
Historical terminal records and version1 monetary evidence are not re-certified, rewritten or backfilled; downstream consumers still need the broader canonical-contract/history audit. The new tag describes this writer check, not cryptographic proof or a completed privileged-client audit.
```

- Source field: `limitations`

```text
FakeFirestore does not supply real commit isolation. Initial helper controls needed a valid legacy payable budget; an unsynchronized concurrent run exposed partial fake-commit visibility. The concurrency test now explicitly serializes fake commits with competing queries; only the unrun real Firestore tests can verify actual isolation.
```

- Source field: `limitations`

```text
Accepted-quote/assignment provenance, canonical financial lifecycle, reservation recovery, reconciliation, refund/payout/ledger and other sinks remain unfinished. No fee/flag/provider/deploy authorization inferred.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Partial only: source review and no-cost test preparation can proceed; the required JVM/Android/emulator/device evidence is not available here. Do not install paid tooling or add/change dependencies without authorization.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "M — 3–7 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 5 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-058` — Collection lookup must reject ambiguous and malformed identities

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/src/momoConfirmation.ts
```

**Item 3**

```text
functions/test/momoConfirmation.test.mjs
```

**Item 4**

```text
functions/test/callables/collectionLookupIdentity.test.mjs
```

**Item 5**

```text
functions/test/handlers.emulator.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Never coerce stored payer into an authenticated uid or select first of multiple matching provider aliases.
```

**Item 2**

```text
Unique canonical document IDs, unique provider aliases and same-row dual matches still resolve; unknown/colliding references fail without writes; lookup errors cannot bypass checks.
```

**Item 3**

```text
Malformed nonterminal provider references cannot acquire credentials, query provider, certify success or fund escrow. Hold only exact snapshot; stale CAS cannot overwrite.
```

**Item 4**

```text
No automatic retry, history rewrite, flag/policy/rule widening; real Firestore/provider/Android evidence remains a release gate.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Three new compiled-runtime cases cover malformed reference hold, stale CAS and unchanged terminal semantics; full confirmation45/45 pass.
```

- **integration_tests:**

**Item 1**

```text
Seven actual assembled status-callable/mapper tests with FakeFirestore (no provider/network); combined confirmation/lookup52/52 pass.
```

**Item 2**

```text
Two real Firestore assembled-handler tests written/syntax checked NOT RUN (no Java). Fakes do not prove commit isolation.
```

- **security_tests:**

**Item 1**

```text
Four compiled mutations (payer coercion, duplicate acceptance, document/alias collision acceptance, malformed-reference bypass) fail1/1/1/3 tests; bytes restored and TypeScript rebuilt.
```

**Item 2**

```text
Owner denial, unknown refs, no writes on ambiguity, query error propagation, original malformed evidence preservation and no job/escrow creation tested.
```

- **test_results:**

**Item 1**

```text
Fresh baseline2686/2686. New regressions initial45pass6fail/51 ->51pass; seventh callable7/7pass.
```

**Item 2**

```text
Final build2696/2696=2238core+458callable pass0fail/skip; core96.68/90.50/96.48, entry52.31/67.13/57.26, whole79.48/85.89/86.63. Handler pin280 written, not run locally.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: local compiled runtime and assembled callable regressions pass; ambiguity/race/history and real provider/Firestore/Android/operator validation remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete. Provider/real Firestore/Android/operator/deployed acceptance unrun. No external verification.
```

- Source field: `limitations`

```text
Bounded reads do not enforce global alias uniqueness or prevent concurrent alias insertion. Canonical identity/history audit and duplicate remediation remain open.
```

- Source field: `limitations`

```text
Direct-ID reads require an additional equality query; backend lookup failures intentionally fail closed. No UUID-format migration or terminal-history repair.
```

- Source field: `limitations`

```text
FULL-001 canonical workflows, reservations/reconciliation/refunds/payouts/ledger and independent backlog remain open.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-001 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-059` — Confirmation must retain the authorized server snapshot

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/test/callables/collectionAuthorizedSnapshot.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
No replacement payer, provider reference or aliased document can be adopted between authorization and confirmation.
```

**Item 2**

```text
Stale pending snapshots cannot update replacement/deleted rows or recreate a payment; error instructs no payment retry.
```

**Item 3**

```text
Terminal responses may reflect the authorized snapshot; no unauthorized replacement outcome is exposed. Preserve historical semantics and legitimate unique aliases.
```

**Item 4**

```text
Retain server-only credentials/provider verification and CAS success/escrow commit. No financial flag/policy/rule widening or deployment.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
No pure-core API change; existing2238core tests and coverage floor remain green.
```

- **integration_tests:**

**Item 1**

```text
Four new real assembled-callable/FakeFirestore regressions: payer replacement, alias retarget, stale hold and deletion interruption.0pass4fail ->4pass. Actual mapper/orchestration/CAS helper executed, no provider contact.
```

**Item 2**

```text
Existing real-Firestore concurrent confirmation/recovery handlers written/unrun; this iteration does not claim actual isolation or provider acceptance.
```

- **security_tests:**

**Item 1**

```text
Independent compiled mutation restores dependency reload and fails all4 tests; original bytes restored and rebuilt before authoritative full verification.
```

**Item 2**

```text
No second public reference lookup; notification identity and confirmed snapshot stay aligned. Original owner receives only selected snapshot, not another payer outcome.
```

- **test_results:**

**Item 1**

```text
Final TypeScript rebuild2700/2700backend=2238core+462callable0fail/skip.
```

**Item 2**

```text
Core96.68/90.50/96.48; entry52.36/67.17/57.26; whole79.49/85.91/86.63. Existing handler280/SOS6/rules215 pins unchanged; unrun locally.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: authorized snapshot pinning connected across both entry points with4red-to-green assembled security regressions. Actual Firestore/provider/Android/operator and broader identity/financial verification open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete/external. Fakes do not prove real Firestore commit isolation. Actual provider/Android/operator/deployed acceptance absent.
```

- Source field: `limitations`

```text
Terminal responses use selected snapshot and are not a freshness guarantee; concurrent privileged mutations require broader immutable-binding/history audit.
```

- Source field: `limitations`

```text
Global alias uniqueness/concurrent alias insertion and FULL-001 canonical financial lifecycle remain unresolved.
```

- Source field: `limitations`

```text
Safe independent dependency-boundary hardening, not permission to enable payments or skip blocked policy/provider evidence.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-001 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
No new recurring cost for code and local tests alone; any deployed Firebase/CI/service use requires measured volume and an approved budget.
```

---

### `FULL-060` — Malformed or unknown collection state cannot certify success or enter verification

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/src/momoConfirmation.ts
```

**Item 3**

```text
functions/test/momoConfirmation.test.mjs
```

**Item 4**

```text
functions/test/callables/collectionStoredState.test.mjs
```

**Item 5**

```text
functions/test/handlers.emulator.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Malformed or unknown stored state cannot manufacture success, acquire credentials, query provider, mutate payment or fund escrow.
```

**Item 2**

```text
Repeated verification stays read-only and owner-only; malformed status/version/timestamp evidence retained for explicit manual reconciliation.
```

**Item 3**

```text
Recognized PENDING/UNKNOWN and terminal string compatibility retained; do not map legacy or other payment-system statuses into canonical collection evidence.
```

**Item 4**

```text
No financial flags/policies, client/rules/index contracts or history migration changed; real provider/Firestore/Android acceptance remains open.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Three compiled-runtime cases cover malformed types/unknown state across provider outcomes, repeated effect-free orchestration, and valid string state/history compatibility. Expanded confirmation48/48 pass.
```

- **integration_tests:**

**Item 1**

```text
Three actual assembled-callable/mapper FakeFirestore cases exercise array-success coercion, repeated unknown-state reads/owner denial and historical canonical evidence. New combined runtime+callable51/51 pass.
```

**Item 2**

```text
One real-Firestore assembled-handler case written/syntax checked NOT RUN (no Java); no claim of provider or commit-isolation proof.
```

- **security_tests:**

**Item 1**

```text
Compiled mapper-coercion and both-state-guard removal mutations fail2/4 tests; bytes restored before build/full suite.
```

**Item 2**

```text
No config/token/provider/writes/escrow on invalid state; original malformed evidence preserved. Client write authorization audit remains separate.
```

- **test_results:**

**Item 1**

```text
Fresh baseline2700pass; new regressions47pass4fail of51 ->51pass.
```

**Item 2**

```text
Final build2706/2706backend=2241core+465callable pass0fail/skip; core96.69/90.54/96.48, entry52.39/67.33/57.26, whole79.51/85.97/86.64. Handler pin281 written, not executed locally.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: canonical state validation connected through both confirmation entry points; red-to-green runtime/assembled regressions pass. Explicit historical reconciliation and real provider/Firestore/Android acceptance remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete/external. No real provider/Firestore/Android/operator/deployment acceptance.
```

- Source field: `limitations`

```text
Reconciliation response is read-only, not a persisted hold, evidence repair or operator workflow; unknown statuses remain original for explicit resolution.
```

- Source field: `limitations`

```text
Known genuine terminal semantics unchanged; no history re-certification. Canonical financial lifecycle/readers, immutable bindings and privileged-write audit remain open.
```

- Source field: `limitations`

```text
Safe independent fail-closed slice before FULL-001 completion; no rollout authorization or policy/fee change.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-001 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 5 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If separately authorized for live use: provider transaction/settlement charges, Firebase reads/writes/Functions, reconciliation and support; no rate or budget is inferred.
```

---

### `FULL-061` — Stored currency coercion cannot manufacture monetary success evidence

- **Status:** `TESTING`
- **Priority:** `P0`
- **Category:** **C**

**Category rationale (provisional)**

```text
Full acceptance is externally gated: an owner/legal/provider/operational decision or external evidence is not present in this checkout. Do not invent policy, credentials, service approval, or live state; safe source review and isolated tests can still be prepared.
```

**Dependencies**

- `FULL-001` — `IMPLEMENTING` — Canonical payment contracts

**Files named by the canonical PRD (as recorded; not proof of changed files)**

**Item 1**

```text
functions/src/index.ts
```

**Item 2**

```text
functions/test/callables/collectionCurrencyMapping.test.mjs
```

**Acceptance criteria**

Recorded in PRD: Yes.

**Item 1**

```text
Coercible durable currency cannot acquire successEvidenceVersion or jobReferenceEvidenceVersion, externalId provenance or escrow application from a matching provider response.
```

**Item 2**

```text
Exact UGX still commits checked success/escrow once; read-only retry does not repeat provider query or payment writes.
```

**Item 3**

```text
Incomplete provider evidence stays UNKNOWN, then complete evidence reconciles malformed durable currency without certification.
```

**Item 4**

```text
Keep original malformed currency/history, revision-CAS and all financial flags/policies/rules/index/client contracts unchanged.
```

**Test and evidence status (source PRD fields, copied as recorded)**

- **verification:**

Unknown — not recorded in the source PRD; not inferred.

- **unit_tests:**

**Item 1**

```text
Existing strict amount/currency core regressions and2241core tests remain green; no pure-core API or policy change.
```

- **integration_tests:**

**Item 1**

```text
Three actual assembled-callable/mapper/token-status adapter/parser/core/update-success helper cases, Firestore+HTTP+FCM I/O substituted. Corrected fixture1pass2fail ->3pass.
```

**Item 2**

```text
No actual provider, Firestore emulator, operator or Android acceptance; fake isolation and substituted server timestamp do not establish deployed semantics.
```

- **security_tests:**

**Item 1**

```text
Compiled mapper mutation restoring currency String coercion fails2tests; bytes restored and rebuilt before full verification.
```

**Item 2**

```text
Malformed evidence/provenance/escrow absence, raw currency preservation, UNKNOWN recovery, valid exact success and no-write/no-query retry asserted.
```

- **test_results:**

**Item 1**

```text
Final TypeScript build2709/2709backend=2241core+468callable0fail/skip.
```

**Item 2**

```text
Core96.69/90.54/96.48; entry52.82/67.33/58.49; whole79.68/85.95/86.89. Handler281/SOS6/runnable rules215 unchanged, unrun locally.
```

- **independent_verification:**

Unknown — not recorded in the source PRD; not inferred.

- **evidence_required:**

Unknown — not recorded in the source PRD; not inferred.

- **verification_note:**

```text
TESTING: live currency boundary fixed and assembled HTTP-adapter/parser/commit regressions pass with substituted I/O. Real provider/Firestore/Android and canonical/history workflows remain open. NOT READY.
```

**Specific blockers recorded by the inventory extraction**

- Source field: `limitations`

```text
TESTING, not complete/external. Actual provider/Firestore/Android/operator and deployed acceptance absent.
```

- Source field: `limitations`

```text
Initial0pass3fail included a fixture defect: unmaterialized serverTimestamp made replay escrow false. Fixture models transform with actual SDK Timestamp and retains original replay assertion; production unchanged.
```

- Source field: `limitations`

```text
Initial positive setup reached FCM credential resolver and failed. FCM now explicitly stubbed, as are axios token/status methods; no real-provider acceptance inferred.
```

- Source field: `limitations`

```text
No history re-certification, canonical financial migration, global alias uniqueness/race closure or completed privileged-write audit.
```

**Startability**

- Full story can start now: **No**
- Safe scoped repository work can start now: **Yes**
- Scope/conditions:

```text
Not for full acceptance: unresolved dependencies: FULL-001 (IMPLEMENTING). Independent tests/docs may proceed without pretending the dependency is complete.
```

**Effort estimate (low-confidence engineering triage; not an owner estimate)**

```text
{
  "range": "S — 1–3 engineer-days",
  "confidence": "low; triage-level only",
  "basis": "Approximate repository effort from 4 recorded acceptance items, 2 likely files, and recorded test scope; excludes external waits, reviews, release work, and operating costs."
}
```

**Likely operating-cost drivers (not prices or budgets)**

**Item 1**

```text
If real records are used: Firebase Storage bytes/egress, Firestore metadata and human review time; no real-data migration or upload is authorized.
```

---
