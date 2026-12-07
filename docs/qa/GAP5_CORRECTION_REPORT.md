# GAP5 — production defect correction programme (final report)

Correction pass resolving **D1**, **D2** and the reported **D3** from the 26-task verification
programme. Run on branch `arena/15535ed2-skills-exchange`, base HEAD `3a40682`.

**GAP5 is not approved and not complete.** Status remains `VERIFICATION_PENDING`.
Nothing was committed, pushed, merged or deployed.

## 1. Tasks completed

All 12 tasks. Task 10 (emulator readiness) is complete as an assessment but **blocked** from
execution — see §7.

## 2. Production defects fixed

| # | Defect | Correction | Evidence |
|---|--------|-----------|----------|
| **D1** | Provider `updatedAt` not restored by compensation, leaving a false "changed at" signal on a *failed* decision | Captured `{present, value}` from `priorProvider` / `providerDoc`; restored it in the same conditional write (`FieldValue.delete()` when it was absent); recorded it in the marker evidence. Fixed at **both** sites: activation `index.ts:2847-2910` and suspend `index.ts:3272-3348`. | `updatedAt` now returns from `{}` to `ORIGINAL_SENTINEL`; absent stays absent; concurrent change preserved |
| **D2** | A KYC decision for a nonexistent worker succeeded, created an APPROVED `worker_kyc` record from nothing, and wrote a misleading `KYC_APPROVE` audit row | `index.ts:2693-2704` — the callable now reads `users/{uid}` and throws `not-found` before any write. Deliberately checks the **user**, not the KYC document, so a genuine first review (no KYC row yet) still works. | was `{success:true, status:APPROVED, 1 audit row}` → now `not-found`, 0 documents, 0 audit rows |

## 3. Production defects remaining

**None known.** D3 was investigated and **did not reproduce** — see §8.

**Correction (added in the suspension-restoration follow-up; see §11).** This section originally
claimed the suspend-path timestamp restore "is not directly covered by an end-to-end test" and was
"verified by equivalence with `S3e`/`S3f`/`S3g`, not observed directly". **That was wrong on both
counts**, and the independent review demonstrated it:

- The path *is* exercised end-to-end. `E4` (`adminAuditFailSafe.test.mjs:752`) drives
  `resolveDispute` with `WORKER_SUSPENDED` against a failing `admin_audit`, and
  `handlers.emulator.mjs:614` exercises a `WORKER_SUSPENDED` resolution too. The restore demonstrably
  runs: a probe against the unmodified build restored `updatedAt` and recorded the marker
  `WORKER_SUSPEND`/`succeeded`.
- Equivalence with `S3e`/`S3f`/`S3g` was **not** a valid basis for confidence. Those tests exercise
  the *activation* call site. Mutating only the suspension restore left all 57 focused tests green,
  so the equivalence claim was exactly the blind spot.

What was genuinely missing was narrower and is now closed by `S3h` (§11): no test asserted the
provider document's `updatedAt` after a failed suspension. The code was right; the assertion was absent.

## 4. Tests added (9 in this programme; `S3h` added later — see §11)

`functions/test/callables/reconciliationAndVersion.test.mjs`

| Test | Covers |
|------|--------|
| `S3e` | failed decision restores the provider's previous `updatedAt` (D1) |
| `S3f` | absent `updatedAt` restored as **absent**, not null/"" |
| `S3g` | concurrent `updatedAt` change is not overwritten |
| `S3h` *(added later)* | failed `WORKER_SUSPENDED` restores the suspension's overwritten `updatedAt` — the suspend-site counterpart of `S3e` (§11) |
| `S4` | KYC decision for a nonexistent worker refused, nothing written (D2) |
| `S4b` | existing worker with no KYC document still reviewable (first review) |
| `S4c` | pending / approved / rejected KYC all still reviewable |
| `D3a` | decision + audit both succeed → success, one audit row, no marker |
| `D3b` | audit fails, compensation succeeds → error, decision undone, marker written |
| `D3c` | audit **and** marker store both unavailable → error, and the message says the log is the only record |

Also corrected: `seeded()` fixtures in both callable test files now include the worker's `users`
record (without it they no longer modelled a real review); the `R1` marker-evidence assertion
updated for the extended evidence; the `C2` call-site line pin updated twice as code moved.

## 5. Tests passed and failed

- **Full backend suite: 1025 pass / 0 fail / 0 skipped** (was 1016 before this programme).
  *(Follow-up: **1026 / 0 / 0** after `S3h` was added — see §11.)*
- Focused: `reconciliationAndVersion` 34/34, `adminAuditFailSafe` 23/23, `fakeFirestoreConcurrency` 5/5.
- `tsc --noEmit`: 0 errors. Build clean, freshness OK.
- Guards: **9/9 pass**, including `check_suite_counts` (pins moved to 1025 / 76, later 1026 / 77), its selftest,
  and `report_coverage_transparency --check-docs`.

Failures encountered during the run, all corrected:
5 tests broken by the D2 guard (fixture gap), 4 more in `adminAuditFailSafe` (same gap),
1 in `C2` (line pin), 1 in `R1` (evidence shape), and the suite-count / coverage guards.

## 6. Mutation results — all 6 killed

| Mutant | Killed by |
|--------|-----------|
| M1 missing timestamp restoration | 5 failures incl. `S3e`, `S3f` |
| M2 approval of a nonexistent worker | 1 failure (`S4`) |
| M3 silently ignored marker failure | 1 failure (`D3c`) |
| M4 blind restoration | 5 failures |
| M5 blind deletion | 1 failure (`S3b`) |
| M6 audit outside the transaction | 1 failure |

## 7. Emulator coverage — BLOCKED

**Exact blocker:** the Firestore emulator needs Java and `firebase-tools`; neither is present in
this environment (`java: ABSENT`, `firebase-tools` absent from root and `functions/` node_modules).
CI runs it as `npx firebase emulators:exec --config ../firebase.json --only firestore --project
demo-skills-exchange "npm run test:handlers"` on a runner with JDK 17 + network.

Missing emulator coverage for GAP5 — **no emulator test drives these paths** (correction: the
blanket claim that no emulator test drives *any* GAP5 path was wrong — `resolveDispute` is wrapped at
`handlers.emulator.mjs:75` and a `WORKER_SUSPENDED` resolution is driven at `:614`, though it asserts
the activation flag and not `updatedAt`. The genuinely uncovered items are:)

- `completeAuditReconciliation` transaction atomicity.
- `recordAuditReconciliation` create-or-get contention.
- `lastUpdateTime` precondition rejection on real `update` / `delete`.
- `writeTime` returning a genuine `Timestamp`.
- **The D1 and D2 corrections themselves** — both are verified only against the fake.

Required fixtures: a `users/{uid}` document, a `worker_kyc/{uid}` document, a writable
`admin_audit`, and a deliberately failing `admin_audit` (via rules or a storage stub).
Required config: `firebase.json` with a `firestore` emulator block, `--project demo-*`.

Tests that rely only on fake Firestore: `reconciliationAndVersion` (35, including `S3h`), `adminAuditFailSafe`
(23), `fakeFirestoreConcurrency` (5) — all 63 GAP5 tests.

## 8. D3 — retracted, not a defect

The earlier programme reported that a failed reconciliation-marker write "may not be surfaced
correctly". **It does not reproduce.** Investigated in Task 5 and confirmed:

- The marker path is only reached *after* the audit write failed and compensation already ran.
- `compensationSummary` (`index.ts`) already branches on `markerWritten`, and when it is false it
  says: *"The reconciliation record could NOT be saved; the server log is the only record of this
  failure."*
- The caller receives `internal`, never `success`.

The original report came from a probe that compared a **rejection** against `success=YES`; the
rejection path never returns `success`, so the probe misreported. My own first attempt at a test
(`D3c`) was also wrong for a different reason — it failed only the marker while letting the audit
succeed, and reconciliation is never reached in that case, so success was correct. The test now
fails both stores.

**No code change was needed or made for D3.**

## 9. Remaining risks

1. Both corrections are verified **only against the fake Firestore**. Real-server
   compare-and-swap, `writeTime` shape and `FieldValue.delete()` marshalling are unobserved.
2. The fake stores `FieldValue.serverTimestamp()` as an **unresolved sentinel** (renders `{}`), so
   `updatedAt` assertions can only prove "restored to the previous value", never a real timestamp.
3. ~~The suspend-path D1 fix has no direct end-to-end test~~ — **corrected, see §3 and §11.** The path was
   already driven by `E4` and `handlers.emulator.mjs:614`; what was missing was an assertion on the
   restored `updatedAt`, added as `S3h`.
4. `users/{uid}` is used as the worker-existence gate. If a worker record is deleted while their
   `worker_kyc` survives, their reviews become unreachable — safe-direction, but worth knowing.
5. No staging or production verification of anything.

## 10. Git state

- Branch: `arena/15535ed2-skills-exchange`
- HEAD: `3a40682` (unchanged — nothing committed)
- Working tree: dirty, as it was at the start; this programme **added** changes to
  `functions/src/index.ts`, the two callable test files, `.github/workflows/ci.yml`, and five
  documentation files. Nothing was reset, cleaned, stashed or overwritten.
- `prd.json` and `requirement_file.md`: **untouched by this programme** (mtime predates the first
  edit; GAP-005 remains `VERIFICATION_PENDING`).

## Verification status

**Verified:** D1 and D2 corrections; the failure matrix; 1025/1025 tests; mutation kill matrix;
guards; typecheck.

**Partially verified:** the "identical value" compensation case (covered by `V3` only).

**Verified since (§11):** the suspend-path D1 restore, now asserted directly by `S3h` and proved
by mutation — removing only the suspension restore makes `S3h` fail (34/1) while everything else
stays green.

**Not verified:** anything against a real Firestore server, the emulator, staging or production.

**Blocked:** emulator execution (no Java / `firebase-tools` in this environment).

## 11. Follow-up: suspension restoration test (`S3h`)

Added after the independent review found that **removing only the suspension-site `updatedAt`
restore was detected by zero tests**. This section distinguishes three things that the §3 wording
had conflated.

### 11.1 Existing suspension *workflow* coverage (pre-existing, not new)

The `WORKER_SUSPENDED` branch was already exercised end-to-end before this follow-up:

| Test | Drives | Asserts |
|------|--------|---------|
| `E4` — `adminAuditFailSafe.test.mjs:752` | `resolveDispute` with `WORKER_SUSPENDED` + failing `admin_audit` | operator message, dispute status — **not** the provider document |
| `handlers.emulator.mjs:614` | `WORKER_SUSPENDED` resolution under the Firestore emulator | `providers/{uid}.isActivated` — **not** `updatedAt` |

So the earlier claim of "no direct end-to-end coverage" was false. The branch runs; the *timestamp
restoration* was simply never asserted.

### 11.2 New assertion (`S3h`)

`functions/test/callables/reconciliationAndVersion.test.mjs`, placed with `S3e`/`S3f`/`S3g` so the
two D1 call sites sit side by side and are covered independently.

Scenario: worker seeded **activated** with `updatedAt: "ORIGINAL_SENTINEL_SUSPEND"`; `resolveDispute`
runs with `WORKER_SUSPENDED`; `admin_audit` refuses every write; compensation runs.

| Assertion | Expected |
|-----------|----------|
| `providers[WORKER].updatedAt` | `"ORIGINAL_SENTINEL_SUSPEND"` (the suspension's stamp is put back) |
| `providers[WORKER].isActivated` | `true` (restored) |
| call result | rejects, `code === "internal"`, message matches `/already marked resolved/i` |
| reconciliation records | exactly 1 |
| `operation` / `entityType` / `entityId` / `actor` | `WORKER_SUSPEND` / `providers` / worker / `admin_1` |
| `intendedBefore` | `{ isActivated: true, updatedAt: "present" }` |
| `intendedAfter` | `{ isActivated: false, updatedAt: "serverTimestamp" }` |
| `compensationStatus` | `succeeded` |
| `auditStatus` / `reconciliationStatus` / `requiresManualReconciliation` | `MISSING` / `PENDING` / `true` |
| `externalEffectPossible` | `false` |

### 11.3 Mutation proof (the acceptance criterion)

A temporary mutant removed **only** the three suspension-site restore lines
(`updatedAt: priorSuspendedUpdatedAt.present ? … : FieldValue.delete()`), leaving `isActivated`
restoration intact. Built on a `/tmp` copy; the repository was never modified (verified: the repo's
`lib/index.js` md5 is identical to the pre-mutation copy).

| Run | Result |
|-----|--------|
| `reconciliationAndVersion` + `adminAuditFailSafe`, unmodified | 57 pass / 0 fail (before `S3h`) |
| Same two suites, mutant, before `S3h` | 57 pass / **0 fail** — the original defect |
| `reconciliationAndVersion`, mutant, with `S3h` | 34 pass / **1 fail — `S3h`** |
| Failure message | *"the timestamp the suspension stamped must be put back, not left as the suspension's stamp"*; expected `ORIGINAL_SENTINEL_SUSPEND` |
| `adminAuditFailSafe`, mutant, with `S3h` | 23 pass / 0 fail (unchanged — confirms `E4` still does not cover it) |
| Unmodified afterwards | `reconciliationAndVersion` **35/35** |

The mutant was discarded; nothing from it remains in the repository.

### 11.4 Counts after this follow-up

Full backend suite **1026 pass / 0 fail / 0 skipped**; callables **77**; pure-core **949**;
`tsc` 0 errors; guards **9/9**. CI pins updated to 1026 and 77 — not to force a pass, but because
one test genuinely exists and a stale pin would be the wrong answer. The historical counts above are
left as they were: 1025/76 describe the state at the time of that programme.
