# Agent 3 Live Checklist — 56 assigned FULL stories

Status read from current `prd.json` (2027-01-02, SHA-256 `440322a6…a39740e`). No status in this table was
changed. "Result" separates code completion from verification completion. `FULL-001`–`FULL-005` are outside
this assignment and were not edited.

| ID | PRD title | Status | Priority | Queue | Depends on | Implementation result |
|---|---|---|---|---|---|---|
| FULL-006 | Collection failure recovery | NOT_STARTED | P0 | Q1 money/D-86 | FULL-003,FULL-005 | not started / blocked |
| FULL-007 | Real MoMo verification | BLOCKED | P0 | Q1 money/D-86 | FULL-002,FULL-004,FULL-005,FULL-006 | not started / blocked |
| FULL-008 | Automatic reconciliation | NOT_STARTED | P0 | Q1 money/D-86 | FULL-001,FULL-006 | not started / blocked |
| FULL-009 | Manual reconciliation | NOT_STARTED | P0 | Q1 money/D-86 | FULL-008 | not started / blocked |
| FULL-010 | Refund eligibility | TESTING | P0 | Q1 money/D-86 | FULL-001,FULL-005 | pre-existing impl; local suite pass |
| FULL-011 | Refund idempotency | NOT_STARTED | P0 | Q1 money/D-86 | FULL-010 | not started / blocked |
| FULL-012 | Refund execution | NOT_STARTED | P0 | Q1 money/D-86 | FULL-011 | not started / blocked |
| FULL-013 | Refund status verification | BLOCKED | P0 | Q1 money/D-86 | FULL-012 | pre-existing impl; local suite pass |
| FULL-014 | Refund recovery | NOT_STARTED | P0 | Q1 money/D-86 | FULL-013 | not started / blocked |
| FULL-015 | Atomic refund effects | NOT_STARTED | P0 | Q1 money/D-86 | FULL-014 | not started / blocked |
| FULL-016 | Payout execution | NOT_STARTED | P0 | Q1 money/D-86 | FULL-001,FULL-020 | not started / blocked |
| FULL-017 | Payout recovery | NOT_STARTED | P0 | Q1 money/D-86 | FULL-016 | not started / blocked |
| FULL-018 | Material advances | BLOCKED | P0 | Q1 money/D-86 | FULL-016,FULL-017 | not started / blocked |
| FULL-019 | Atomic dispute settlement | NOT_STARTED | P0 | Q1 money/D-86 | FULL-010,FULL-016 | not started / blocked |
| FULL-020 | Financial ledger | NOT_STARTED | P0 | Q1 money/D-86 | FULL-001,FULL-005,FULL-015 | not started / blocked |
| FULL-021 | Authoritative quotes | IMPLEMENTING | P1 | Q2 marketplace (existing impl) | FULL-001 | pre-existing impl; local suite pass |
| FULL-022 | Quote submission | IMPLEMENTING | P1 | Q2 marketplace (existing impl) | FULL-021 | pre-existing impl; local suite pass |
| FULL-023 | Quote acceptance | IMPLEMENTING | P1 | Q2 marketplace (existing impl) | FULL-022 | pre-existing impl; local suite pass |
| FULL-024 | Job synchronization | IMPLEMENTING | P1 | Q2 marketplace (existing impl) | FULL-023 | pre-existing impl; local suite pass |
| FULL-025 | Dispatch eligibility and pauses | TESTING | P0 | Q2 marketplace (existing impl) | — | pre-existing impl; local suite pass |
| FULL-026 | Real provider directory | NOT_STARTED | P1 | Q3 lifecycle external/device | FULL-025 | not started / blocked |
| FULL-027 | Accurate location | NOT_STARTED | P1 | Q3 lifecycle external/device | FULL-026 | not started / blocked |
| FULL-028 | Durable notifications | NOT_STARTED | P1 | Q3 lifecycle external/device | FULL-024 | implemented this session: durable push outbox (3 attempts/60 min, 5-min sweep, retention backstop); FCM/handset + deployment evidence missing; NOT DONE |
| FULL-029 | Reliable chat and pagination | IMPLEMENTING | P1 | Q3 lifecycle external/device | — | not started / blocked |
| FULL-030 | Executed secure recovery | NOT_STARTED | P1 | Q4 operator/recovery decision | — | not started / blocked |
| FULL-031 | Incapacity operator lifecycle | NOT_STARTED | P1 | Q4 operator/recovery decision | FULL-019 | not started / blocked |
| FULL-032 | Incapacity reference recovery | NOT_STARTED | P1 | Q4 operator/recovery decision | FULL-031 | not started / blocked |
| FULL-033 | Incapacity timer clocks | NOT_STARTED | P1 | Q4 operator/recovery decision | FULL-031 | not started / blocked |
| FULL-034 | Operator backend | NOT_STARTED | P1 | Q4 operator/recovery decision | FULL-009,FULL-031 | not started / blocked |
| FULL-035 | Operator Android workflow | NOT_STARTED | P1 | Q4 operator/recovery decision | FULL-034 | not started / blocked |
| FULL-036 | KYC payload compatibility | TESTING | P1 | Q5 identity/training/security | — | pre-existing impl; local suite pass |
| FULL-037 | KYC changes-required resubmission | TESTING | P1 | Q5 identity/training/security | FULL-036 | pre-existing impl; local suite pass |
| FULL-038 | Authoritative training | IMPLEMENTING | P1 | Q5 identity/training/security | FULL-037 | partial source; acceptance incomplete |
| FULL-039 | Client-write security audit | IMPLEMENTING | P0 | Q5 identity/training/security | FULL-036 | partial source; acceptance incomplete |
| FULL-040 | Dispute callable boundary | IMPLEMENTING | P0 | Q5 identity/training/security | FULL-019,FULL-039 | partial source; acceptance incomplete |
| FULL-041 | Authentication audit | NOT_STARTED | P0 | Q5 identity/training/security | FULL-030,FULL-039 | not started / blocked |
| FULL-042 | Complete data export | IMPLEMENTING | P1 | Q6 privacy/export/retention | FULL-029 | partial source; acceptance incomplete |
| FULL-043 | Recoverable export delivery | IMPLEMENTING | P1 | Q6 privacy/export/retention | FULL-042 | partial source; acceptance incomplete |
| FULL-044 | Deletion blockers | IMPLEMENTING | P0 | Q6 privacy/export/retention | FULL-019,FULL-039 | partial source; acceptance incomplete |
| FULL-045 | Server-discovered deletion | NOT_STARTED | P1 | Q6 privacy/export/retention | FULL-044 | implemented + 10 local tests + 3 emulator cases (CI); NOT DONE |
| FULL-046 | Retention starvation | IMPLEMENTING | P1 | Q6 privacy/export/retention | — | partial source; acceptance incomplete |
| FULL-047 | Single retention policy | BLOCKED | P1 | Q6 privacy/export/retention | FULL-045,FULL-046 | not started / blocked |
| FULL-048 | Meaningful Android instrumentation | NOT_STARTED | P1 | Q7 integration/readiness | FULL-024,FULL-029,FULL-035,FULL-038 | not started / blocked |
| FULL-049 | Cross-system lifecycle integration | NOT_STARTED | P1 | Q7 integration/readiness | FULL-007,FULL-018,FULL-028,FULL-040,FULL-043,FULL-045,FULL-048 | not started / blocked |
| FULL-050 | Final readiness verification | NOT_STARTED | P1 | Q7 integration/readiness | FULL-049,FULL-047,FULL-041 | not started / blocked |
| FULL-051 | Settlement push must not invent escrow application | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |
| FULL-052 | Canonical job statuses must reach SMS delivery | TESTING | P1 | Q8 collection-evidence hardening | FULL-025 | pre-existing impl; local suite pass |
| FULL-053 | SMS fallback must fit the authoritative dispatch window | TESTING | P1 | Q8 collection-evidence hardening | FULL-025,FULL-028 | pre-existing impl; local suite pass |
| FULL-054 | Initial KYC submissions must enter the operator queue | TESTING | P1 | Q8 collection-evidence hardening | FULL-036 | pre-existing impl; local suite pass |
| FULL-055 | Activation prerequisites and durable grant audit must commit atomically | TESTING | P0 | Q8 collection-evidence hardening | FULL-037,FULL-038 | pre-existing impl; local suite pass |
| FULL-056 | Collection evidence must reject fractional decimals before numeric conversion | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |
| FULL-057 | New collection success must carry an exact provider job reference | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |
| FULL-058 | Collection lookup must reject ambiguous and malformed identities | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |
| FULL-059 | Confirmation must retain the authorized server snapshot | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |
| FULL-060 | Malformed or unknown collection state cannot certify success or enter verification | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |
| FULL-061 | Stored currency coercion cannot manufacture monetary success evidence | TESTING | P0 | Q8 collection-evidence hardening | FULL-001 | pre-existing impl; local suite pass |

## Queue intent

- **Q1 money/D-86** — stopped; read-only contract review only. D-86 forbids provider calls, collection
  verification, escrow, refunds, payouts and live reconciliation. Gates verified false.
- **Q2 marketplace** — pre-existing quote/dispatch implementations; local Node suite passes. External
  Android/emulator/provider acceptance remains open.
- **Q3 lifecycle external/device** — needs real cohort, device GPS, FCM handset delivery; not implemented.
- **Q4 operator/recovery decision** — needs D-87 operator architecture, named operators, security review.
- **Q5 identity/training/security** — pre-existing/partial; Android/emulator/App Check evidence open.
- **Q6 privacy/export/retention** — partial; FULL-045 implemented here; FULL-047 legal-blocked.
- **Q7 integration/readiness** — dependency-blocked; NO-GO retained.
- **Q8 collection-evidence hardening** — pre-existing TESTING implementations; local Node tests pass.

## Live state

- Implemented this session: **FULL-045** (posted- and assigned-job server discovery + fail-closed scope; 10 local tests; NOT DONE).
- Second increment: `functions/test/handlers/accountDeletionScope.emulator.mjs` adds 3 real-Firestore emulator cases (inventory separation, per-role overflow fail-closed, exact-page EOF); CI handler pin moved 312 → 315 and `docs/qa/TEST_STRATEGY.md` counts corrected. Locally only parsed — no emulator.
- Marked DONE: **0**.
- No PRD story object was edited.
