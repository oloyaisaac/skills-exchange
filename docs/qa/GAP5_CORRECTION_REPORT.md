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

## 12. Follow-up: emulator verification attempt (2026-11-24)

Attempt to move GAP5 from fake-Firestore-only verification toward real emulator verification.
**Outcome: blocked before any emulator test ran.** Nothing below should be read as emulator evidence.

### 12.1 Environment, measured

| Tool | Required (from CI) | Present here |
|---|---|---|
| JDK | 21, temurin — `ci.yml:158-161` | **absent**; no JVM anywhere on the filesystem |
| `firebase-tools` | 13 — `ci.yml:164` | **absent** from all three `node_modules` |
| Node / npm | 22 | v22.22.3 / 10.9.8 |
| Firestore emulator JAR | fetched by the CLI on first run | not cached |

Reachability, measured with `curl`:

| Host | Needed for | Result |
|---|---|---|
| `registry.npmjs.org` | `firebase-tools` | **200** — installable |
| `storage.googleapis.com` | **the emulator JAR** | **000** (SSL blocked) |
| `api.adoptium.net` / `download.oracle.com` | the JDK | **000** |
| apt repositories | the JDK | `E: Unable to locate package openjdk-17-jre-headless` |

Installing `firebase-tools` from npm would succeed and **still not unblock anything**, because the
CLI cannot download the emulator JAR. Both a JDK and network access to the JAR host are required.
`--only firestore` is the CI invocation; nothing here touches a real project or credential
(`--project demo-skills-exchange`, and the emulator ignores ADC).

### 12.2 Harness changes made (preparation, executed by nobody)

`functions/test/handlers.emulator.mjs`:

1. **Imported the three callables that were missing** — `reviewWorkerApplication`,
   `setWorkerActivationStatus`, `completeAuditReconciliation` — and added `ft.wrap` entries
   (`reviewApplication`, `setActivation`, `completeReconciliation`).
2. **Added `worker_kyc` and `admin_audit_reconciliation` to `RESET_COLLECTIONS`.** Both are written
   by the callables above and neither was reset. Without them a leftover KYC row silently changes
   the next test's activation gate, and a leftover marker makes "no marker was written"
   unassertable — the same class of leak the file's own AUDIT-R31 comment describes for
   `admin_audit`.

Verified without an emulator: the file parses (`node --check`); all three names resolve as
functions in `lib/index.js`; `ft.wrap` accepts all three and leaves the module's exports at 63/63,
so no function registry is mutated; the harness loads and fails only with
`14 UNAVAILABLE: connect ECONNREFUSED 127.0.0.1:8080`, i.e. at the emulator, not in the wiring.

**These changes add no coverage.** Zero tests call the new wrappers. `reset()` runs once per test
(89 calls, 89 tests), so the two new collections are cleared the moment a test does use them. The
pinned count is unchanged at 89 and will stay that way until tests are written and executed.

### 12.3 What an emulator would add, and what it would not

Genuinely addable: real `Timestamp` values from `serverTimestamp()`, real `FieldValue.delete()`
marshalling, real `lastUpdateTime` compare-and-swap, and real transaction contention for the
`create`-or-get marker.

**Not addable without a production seam:** the audit-failure compensation paths (activation,
suspension, and marker-failure). The fake injects failure by overriding `collection("admin_audit")`.
Under the emulator the write simply succeeds, and:

- Firestore **rules** cannot help — the Admin SDK bypasses rules;
- the compiled ESM exports are read-only, so the helper cannot be stubbed;
- the Firestore emulator has no fault injection.

So those paths remain fake-Firestore-only unless a test-only seam is added to production code,
which is out of scope here. Stated as a limit, not worked around.

### 12.4 Mutation results, re-run against the current suite

Five mutants on a `/tmp` copy (repository `lib/index.js` md5 was identical before and after; the
copy was restored from `ORIG.js` between each run).

| Mutant | Result | Killed by |
|---|---|---|
| M1 activation timestamp restore removed | **KILLED** (53 pass / 5 fail) | `S3e`, `S3f`, `R2`, `S1`, `S1d` |
| M2 suspension timestamp restore removed | **KILLED** (57 / 1) | **`S3h`** — the `S3h` gap is closed |
| M3 D2 nonexistent-worker guard removed | **KILLED** (57 / 1) | `S4` |
| M4 marker failure reported as written | **KILLED** (56 / 2) | `E7`, `D3c` |
| M5 admin gate always true | **KILLED** (56 / 2) | `D1`, `D2` (auth) |

5/5 killed, each by a test whose assertion names the intended defect. M2 is the important one: it
previously survived all 57 focused tests.

### 12.5 Regression after these changes

| Check | Result |
|---|---|
| Full backend suite | **1026 pass / 0 fail / 0 skipped** |
| `reconciliationAndVersion` | 35 / 35 |
| `adminAuditFailSafe` | 23 / 23 |
| `tsc --noEmit` | 0 errors |
| Documentation guards (13) | 13 / 13 |
| `handlers.emulator.mjs` syntax | OK |

### 12.6 Not executed

Every emulator test in `docs/qa/GAP5_EMULATOR_TEST_PLAN.md`. No callable was exercised under the
emulator. No Firestore server of any kind was contacted. GAP-005 remains **`VERIFICATION_PENDING`**.

## 13. Follow-up: Windows execution package (2026-11-24)

The cloud agent cannot reach `storage.googleapis.com` (emulator JAR) or any JDK host, so emulator
execution was handed to the project owner's Windows machine. This round **prepared** that run.

### 13.1 What was added

| File | Purpose |
|---|---|
| `scripts/windows/Check-EmulatorPrerequisites.ps1` | Reports PASS / FAIL / MISSING for Java 21, Node 22, npm, firebase-tools 13, the Firestore port, the build, the harness, and `.firebaserc` project isolation. Installs nothing, writes nothing, authenticates to nothing. |
| `docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md` | Copy-and-paste PowerShell: check tools, install the pinned CLI locally, start `--only firestore`, run the harness, stop it, confirm no production project was touched. |
| `functions/test/handlers.emulator.mjs` | **9 new tests** calling `reviewWorkerApplication`, `setWorkerActivationStatus` and `completeAuditReconciliation` through their real handlers; `worker_training` added to `RESET_COLLECTIONS`. |

### 13.2 Safety finding: the repository defaults to a production project

`.firebaserc` is **tracked in git** and sets `projects.default = "skills-exchange-f9189"`. Any
Firebase command without `--project` resolves to it. Every instruction and the checker itself now
treat this as a hard gate: `--project demo-skills-exchange` is mandatory on every command, and the
checker fails if the default is not a `demo-*` id.

### 13.3 Defect found while writing the tests

`worker_training` was also missing from `RESET_COLLECTIONS`. `setWorkerActivationStatus` refuses to
activate a worker whose training is not `COMPLETED`, so a training row left by one test would change
the next test's outcome. This is the third instance of the same leak class in that list (after
`admin_audit`, and after `worker_kyc` / `admin_audit_reconciliation` found in the previous round).

### 13.4 A bug in my own first draft, caught before execution

The first version of the reconciliation test asserted that replaying a completion with the same note
adds no audit row, by comparing collection sizes before and after. Reading `completeAuditReconciliation`
showed the replay returns **before** any transaction, so the assertion was right about the outcome but
was written against the wrong mechanism — and the first-call count assumption (one row per completion)
was unverified. Rewritten to assert `alreadyComplete: true`, no new audit row, and an unchanged
`completedAt`.

### 13.5 Pinned counts raised on a STATIC count only

The harness went from 89 to 98 tests, so `check_suite_counts` correctly refused the stale pin. The pin
in `.github/workflows/ci.yml` and the three figures in `docs/qa/TEST_STRATEGY.md` were raised to 98 **on
the static `test(` count, not on an executed run**. CI will confirm or refute that number on its first
emulator run. If it differs, the pin is wrong and must be corrected from the observed output — never
the reverse.

### 13.6 Regression in this environment

| Check | Result |
|---|---|
| Full backend suite | **1026 pass / 0 fail / 0 skipped** |
| `tsc --noEmit` | 0 errors |
| `handlers.emulator.mjs` syntax | OK |
| Guards (14, incl. `check_test_registration`) | **14 / 14 pass** |

### 13.7 Not executed — stated plainly

**No emulator test has been run.** Not one of the nine new tests, and not one of the 89 existing
ones, has been executed against a Firestore emulator by this programme. The PowerShell script has not
been run on Windows; only its version-parsing regexes were unit-checked against real
`java` / `node` / `npm` / `firebase` output formats. GAP-005 remains **`VERIFICATION_PENDING`**.
