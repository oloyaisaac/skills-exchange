# GAP5 verification — progress log

Independent verification of GAP5 (admin audit and reconciliation). Working state only;
this file records outcomes as tasks complete. GAP-005 remains `VERIFICATION_PENDING`.

Branch: `arena/15535ed2-skills-exchange`. Base state: `b596716` (content-identical to
`origin/main` at the time this run began; PR #185 was squash-merged as `d496978`).

## Task outcomes

| # | Task | Verdict | Notes |
|---|------|---------|-------|
| 1 | Atomic reconciliation completion | PASS | Single transaction; CI/emulator green for the suite. |
| 2 | Reconciliation idempotency | PASS | Replay no-op; different note refused; 5-way concurrent dedup. |
| 3 | Correct S3b | FIXED | Was vacuous (`injected=false`). Deterministic injection at the compensation delete. |
| 4 | Strengthen V4 | FIXED | Competing value now differs from the restored value. |
| 5 | Strengthen S3c | FIXED | Added metadata-preservation and observable-restore assertions. |
| 6 | Created-document cleanup | PASS | All 3 call sites pass the real `created` flag; no hardcoded values. |
| 7 | KYC restoration | PASS | Missing / absent / null / populated all restore correctly. |
| 8 | Provider restoration | **FAIL (production defect)** | `updatedAt` is written by the decision but not restored by compensation. |
| 9 | Failure handling | **FAIL (2 production defects)** | KYC decision on a missing doc succeeds (D2); marker-write failure reported as success (D3). |
| 10 | Firestore preconditions | PASS | admin 13.10.0 / firestore 7.11.6. `lastUpdateTime`→`updateTime` proto; `writeTime` from commit response. |
| 11 | Fake Firestore accuracy | PASS (with documented divergences) | See fake-divergence table below. |
| 12 | Concurrent administrator operations | PASS | 100/100 one-winner across two admins; no lost change; coherent final state. |
| 13 | Reconciliation evidence | PASS | before/after, actor, intended transition, failedAt, statuses all recorded. |
| 14 | Focused GAP5 tests | PASS | 25 + 23 + 5 = 53 tests, all passing. |
| 15 | Complete backend suite | PASS | 1016 pass / 0 fail / 0 skipped. |
| 16 | Mutation testing | PASS | 8 mutants, 7 killed. M6 is not a surviving mutant - see note. |
| 17 | Test determinism | PASS | 20 repeats, 0 failures; timing injection removed. |
| 18 | Suite-count and coverage guards | FIXED | Selftest now derives the pin; 5 coverage docs corrected. |
| 19 | Production call sites | PASS | All 5 audit sites inside try/catch with compensation. |
| 20 | Authorization boundaries | PASS | authorizeAdmin; R3; rules `allow write: if false` on both collections. |
| 21 | Logging and sensitive info | PASS | PII guard passes; compensation log has no PII. |
| 22 | Maintainability | PASS | Single shared compensation helper. |
| 23 | Final regression | PASS | tsc 0; build fresh; 1016/1016; 8/8 guards. |
| 24 | Repository state | PASS | Production code unchanged; prd/requirement preserved. |
| 25 | Final verification report | DONE | `docs/qa/GAP5_FINAL_VERIFICATION_REPORT.md`. |
| 26 | Documentation update | DONE | This log + the final report; GAP-005 left VERIFICATION_PENDING. |

## Defects

### D1 (production, open) — provider `updatedAt` not restored on compensation

- `functions/src/index.ts` L2841-2844: forward write sets `updatedAt: FieldValue.serverTimestamp()`.
- `functions/src/index.ts` L2863-2865: compensation restores only `isActivated`.
- `functions/src/index.ts` L3259-3261 / L3281-3283: the suspend path has the same shape.
- Evidence: `updatedAt` changes from `ORIGINAL_SENTINEL` to a server timestamp (rendered `{}` by the
  fake, which stores the sentinel unresolved) while `isActivated` is correctly restored to `false`.
- Not recorded in the reconciliation marker either, so the trail does not show it.
- No test asserts `updatedAt` on providers, so the suite does not catch it.

### D2 (production, open) — a KYC decision for a nonexistent worker succeeds and creates a phantom record

- `functions/src/index.ts` L2691-2692: `kycRef` is read, but `priorKyc.exists` is never checked.
- Evidence: `reviewWorkerApplication.run({userId:"nobody", decision:"APPROVE"})` returns
  `{success:true, userId:"nobody", newStatus:"APPROVED"}`, writes 1 admin-audit row, and
  `writeIfUnchanged` takes the `create()` branch on `worker_kyc/nobody`.
- Risk: an administrator (or a caller reaching this callable) can approve KYC for a user that does not
  exist, producing an APPROVED KYC record out of nothing plus a success receipt. No test covers it.
- Contrast: other callables in the same file do guard (`L1429`, `L1731`, `L2365`).
- Correction: after L2692, `if (!priorKyc.exists) throw new functions.https.HttpsError("not-found", ...)`
  before any write, plus a test asserting no audit row and no document are created.

### D3 (production, observation) — a failed reconciliation-marker write is reported as success

- Evidence: when `admin_audit_reconciliation` refuses writes, `reviewWorkerApplication` returns success
  with 1 audit row and 0 reconciliation records. The original decision and its audit are intact, so the
  administrative action IS tracked; what is lost is the durable "needs manual reconciliation" marker.
- `recordAuditReconciliation` returns `{ markerWritten: false }` honestly (L5760), and the caller appears
  not to surface that. Not a data-loss issue for the decision itself; documented here rather than
  treated as blocking.

### D4 (test quality, fixed) — S3b asserted nothing
### D5 (test quality, fixed) — V4 passed under a blind-restore mutant
### D6 (test quality, fixed) — S3c could pass with no restoration at all
### D7 (CI, open) — `check_suite_counts --selftest` hardcodes `# pass 19`, now `# pass 67`
### D8 (CI, open) — coverage figures 5379/15376 stale, actual 5967/15965

## Not verified

- No Firestore emulator drives `completeAuditReconciliation`, `recordAuditReconciliation`,
  or the compensation paths. Emulator CI jobs cover rules and other handlers only.
- No staging or production verification of any kind.
- The fake does not resolve `FieldValue.serverTimestamp()` sentinels, so it cannot represent a
  real timestamp value; assertions on `updatedAt` cannot be made meaningful without model work.

## Fake Firestore accuracy (Task 11)

Verified faithful:
- Transaction staging: writes are queued, conflict-checked against the read-set, then applied (L449-468).
- Body re-runs on conflict with a bounded attempt count (`maxAttempts = 5`, L419/L461).
- Rollback restores **both** row values and versions (L505-510) -- an earlier note in this session claimed
  versions were not restored; that was wrong.
- `update`/`delete` enforce `lastUpdateTime` and raise code 9 (L283-313).
- `create` raises code 6 when the document exists (L317-328), including inside transactions.
- Version model is monotonic per write.

Known divergences from real Firestore (do not claim otherwise):
1. `FieldValue.serverTimestamp()` is stored as the **unresolved sentinel object**, not a resolved
   timestamp. Any assertion on such a field is meaningless (it renders as `{}`).
2. No network latency, so transactions that would interleave in production run to completion. This is
   why the S3b timing-based injection silently never fired.
3. Versions are integers, not real `Timestamp` values; `writeTime` is synthesised.
4. No multi-region / contention behaviour, no server-side rule evaluation.

## Mutation matrix (Task 16)

Run against `functions/callables/reconciliationAndVersion.test.mjs` (25 tests) on a throwaway copy.

| Mutant | Result | Killed? |
|--------|--------|---------|
| M1 compensation disabled (early return) | 15 pass / 10 fail | yes |
| M2 blind delete (no precondition) | 24 pass / 1 fail | yes (S3b, after its repair) |
| M3 blind restoration (no precondition) | 21 pass / 4 fail | yes |
| M4 ignored creation flag | 23 pass / 2 fail | yes |
| M5 audit outside the transaction | 24 pass / 1 fail | yes |
| M6 duplicate reconciliation creation disabled | 25 pass / 0 fail | **no - by design** |
| M7 incorrect completion status | 21 pass / 4 fail | yes |
| M8 completion skips the PENDING re-check | 24 pass / 1 fail | yes |

M6 note: disabling the `if (existing.exists) return;` short-circuit does **not** produce a duplicate,
because `transaction.create()` itself throws `ALREADY_EXISTS` (code 6) on an existing document - verified
directly. Duplicate prevention therefore has two independent mechanisms, and removing one leaves the
other intact. This is defence in depth, not a test gap.
