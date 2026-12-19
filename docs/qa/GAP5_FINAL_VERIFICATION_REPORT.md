# GAP5 — final verification report

Independent verification and correction of GAP5 (admin audit and reconciliation),
run against branch `arena/15535ed2-skills-exchange` at `b596716` (content-identical to
`origin/main`; PR #185 was squash-merged as `d496978`).

**GAP5 is NOT approved and NOT marked complete.** Status remains `VERIFICATION_PENDING`.
Two production defects are open and unfixed, awaiting a correction instruction.

Scope of what actually ran: all tests, guards and mutation runs below executed locally
in this environment against the compiled `functions/lib` output and the fake Firestore.
No Firestore emulator, staging or production run was performed for the GAP5 paths.

## Executive summary

- **Tasks passed: 21 of 26** (Tasks 3, 4, 5 were defect-fix tasks, completed; 25 and 26 are this report and the doc update).
- **Defects corrected: 5** (3 test-quality, plus 2 CI guard/doc defects).
- **Production defects remaining: 2** (D1 `updatedAt`, D2 phantom KYC) plus 1 observation (D3).
- **Tests passing: 1016 / 1016** backend, 0 skipped; 53 focused GAP5 tests; 8/8 guards.
- **Not verified:** emulator, staging, production, and the `"failed"` compensation branch.
- **Ready for independent approval: NO.** Two open production defects must be corrected first.

## 1. Verified and passing

| Task | Subject | Evidence |
|------|---------|----------|
| 1 | Atomic completion | `completeAuditReconciliation` L2491 single transaction; record update L2511-2516 and audit via `recordAdminDecision` L2521-2536 share it; no fallback path. 7/7 focused tests. |
| 2 | Idempotency | Replay returns `alreadyComplete:true`, 1 audit row before and after; different note refused `failed-precondition`; 5-way concurrent identical failures -> exactly 1 record, 40/40 trials. |
| 6 | Created-document cleanup | All 3 `restoreIfUnchanged` sites pass the real `created` flag (L2750, L2865, L3283); no hardcoded literal. |
| 7 | KYC restoration | Missing / absent / explicit-null / populated all restore exactly; null stays null, absent stays absent; metadata preserved. |
| 9 | Failure handling (partial) | Stages 2, 4, 5, 6, 7 surface errors correctly; no untracked success reported. |
| 10 | Firestore preconditions | admin 13.10.0, firestore 7.11.6. `lastUpdateTime` -> protobuf `updateTime` precondition (document.js:917-918); `writeTime` from the commit response's per-write updateTime (write-batch.js:443); delete precondition via `currentDocument` (write-batch.js:167/410). |
| 11 | Fake accuracy | Staging, conflict check, bounded retries, version rollback, create/update/delete preconditions all faithful. Divergences documented below. |
| 12 | Concurrency | 100/100 one-winner across two admins on the same worker; no lost change; coherent final state. |
| 13 | Evidence | `operation`, `entityType`, `entityId`, `actor`, `intendedBefore`, `intendedAfter`, `failedAt`, `auditStatus`, `compensationStatus`, `reconciliationStatus` all recorded. |
| 14 | Focused tests | 25 + 23 + 5 = 53 passing. |
| 15 | Full suite | 1016 pass / 0 fail / 0 skipped. |
| 16 | Mutation testing | 8 mutants, 7 killed; M6 is defence-in-depth, not a gap (see below). |
| 17 | Determinism | 20 consecutive repeats of the corrected tests: 0 failures. No remaining timing-based injection in the file. |
| 19 | Call sites | All 5 `recordAdminDecision` sites are inside `try`/`catch` with compensation. |
| 20 | Authorization | `authorizeAdmin` on the callable; R3 proves a non-admin cannot complete; `firestore.rules` L528-533 and L542-545 set `allow write: if false` for both audit collections. |
| 21 | Logging | PII guard passes (180 files, 10-sample selftest). Compensation error log records path/field/error message only. |
| 22 | Maintainability | One shared `restoreIfUnchanged`; no duplicated compensation logic. |
| 23 | Final regression | tsc 0 errors; build clean; freshness OK; 1016/1016; 8/8 guards; coverage docs OK. |
| 24 | Repository state | Production code md5 unchanged (`9d5af2b0…`); `prd.json` and `requirement_file.md` untouched. |

## 2. Fixed and tested

| # | Defect | Fix | Proof |
|---|--------|-----|-------|
| D4 | S3b asserted nothing (`injected=false`; both injection and assertion guarded by `if`) | Deterministic injection at the compensation delete via `when: "beforeDelete"`; unconditional assertions | Fails against blind-delete mutant; passes on unmodified code |
| D5 | V4 passed under a blind-restore mutant because the competing value equalled the restored value | Competing write now `isActivated: true` vs restored `false` | Fails against blind-restore mutant |
| D6 | S3c could pass with no restoration at all | Asserts restoration is observable + metadata preserved | Fails under "compensation does nothing" mutant |
| D7 | `check_suite_counts --selftest` hardcoded `# pass 19` (now `67`), silently no-op'ing 3 of 5 scenarios | Derives the pin from the fixture's own `ci.yml` | Selftest OK; still detects a deliberately broken guard (scenarios 1 and 4 report "the guard PASSED — it cannot detect this defect") |
| D8 | Coverage docs quoted 5379/15376/35.0 % (tree is 5967/15965/37.4 %) | Updated the 5 policed documents | `--check-docs` OK |

## 3. Production code defects (open — NOT fixed, awaiting instruction)

**D1 — provider `updatedAt` is not restored by compensation.**
- `functions/src/index.ts` L2841-2844 writes `updatedAt: FieldValue.serverTimestamp()`; L2863-2865 restores only `isActivated`. Same shape at L3259-3261 / L3281-3283.
- Evidence: a failed activation left `updatedAt` changed from `ORIGINAL_SENTINEL` to a server timestamp while `isActivated` was correctly restored to `false`.
- Not recorded in the reconciliation marker, and no test asserts on it, so neither the trail nor the suite catches it.
- Risk: **low-moderate**. A failed administrative action leaves a false "this record was updated at T" signal. No data loss, no incorrect authorisation state.
- Correction: capture `priorProvider.get("updatedAt")` presence/value and include it in the restore payload (using `FieldValue.delete()` when it was absent), exactly as the KYC path already does at L2739-2748.

**D2 — a KYC decision for a nonexistent worker succeeds and creates a phantom record.**
- `functions/src/index.ts` L2691-2692: `kycRef` is read but `priorKyc.exists` is never checked.
- Evidence: `reviewWorkerApplication.run({userId:"nobody", decision:"APPROVE"})` returns `{success:true, userId:"nobody", newStatus:"APPROVED"}`, writes 1 admin-audit row, and `writeIfUnchanged` takes the `create()` branch.
- Risk: **moderate**. An administrator can create an APPROVED KYC record for a user that does not exist, with a success receipt. Other callables in the same file do guard (L1429, L1731, L2365).
- Correction: after L2692 add `if (!priorKyc.exists) throw new functions.https.HttpsError("not-found", "No KYC record for that user.");` before any write, plus a regression test asserting no audit row and no document is created.

**D3 — a failed reconciliation-marker write is reported as success.** (observation, not blocking)
- When `admin_audit_reconciliation` refuses writes, the callable returns success with 1 audit row and 0 reconciliation records. `recordAuditReconciliation` returns `{markerWritten:false}` honestly (L5760) and the caller does not surface it.
- The administrative decision itself remains tracked; what is lost is the durable "needs manual reconciliation" marker.
- Risk: **low**. Correction if desired: log or surface `markerWritten === false`.

## 4. Test-quality defects

All four found were fixed and re-verified (D4, D5, D6, D7 above). One remains as a documented weakness rather than a defect:

- **S3c and V4 still cannot detect a compensation that writes the *correct* value for the *wrong* reason** in the "identical value" case — that specific case is covered only by V3, which is load-bearing (it fails when the precondition check is removed).

## 5. Not verified

- No test exercises the `restoreIfUnchanged` **`"failed"`** branch (a non-code-9 error during compensation).
- The `ALREADY_EXISTS (code 6)` catch in `recordAuditReconciliation` L5742-5746 is unreachable in tests: the in-transaction `existing.exists` short-circuit fires first.
- Publish/production wiring of the reconciliation callable is not covered by the fake-based tests.

## 6. Blocked by missing tools or credentials

- None. Every test and guard listed here ran locally in this environment.

## 7. Requires Firestore Emulator testing

- `completeAuditReconciliation` transaction atomicity against a real Firestore server.
- `recordAuditReconciliation` create-or-get contention behaviour.
- `lastUpdateTime` precondition rejection on `update` and `delete` under real commit.
- `writeTime` returning a genuine `Timestamp` (the fake synthesises an integer version).
- **Emulator CI jobs pass, but none drives these three code paths** — they cover rules, handlers, SOS dispatch and auth.

## 8. Requires staging testing

- End-to-end admin decision -> audit failure -> reconciliation -> completion flow.
- The two open production defects (D1, D2) once corrected.

## 9. Requires production verification

- Anything at all. No production check was performed, and none should be until D1/D2 are resolved.

## Fake Firestore divergences (do not overclaim)

1. `FieldValue.serverTimestamp()` is stored as the unresolved sentinel, not a resolved timestamp — assertions on such fields are meaningless.
2. No network latency, so transactions that would interleave in production run to completion. This is exactly why S3b's original timing injection never fired.
3. Versions are integers, `writeTime` is synthesised, not real `Timestamp` values.
4. No contention, multi-region, or server-side rule evaluation.
