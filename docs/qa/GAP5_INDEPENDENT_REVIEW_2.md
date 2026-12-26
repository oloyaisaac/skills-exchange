# GAP5 — independent verification after the D1/D2 corrections

Independent re-verification of the correction programme. Read-only: **no production changes were
made in this round.** Branch `arena/15535ed2-skills-exchange`, HEAD `3a40682` (exactly the declared
base). GAP5 remains `VERIFICATION_PENDING` and is not approved by this report.

## Verdict

**Not ready for Emulator testing — one test-coverage defect to fix first.**

The two production corrections are sound. The problem is that the **suspension half of D1 has no
independent test coverage**: a regression that removed only the suspend-site restore is caught by
none of the 57 focused tests. That is a one-test fix, not a redesign.

---

## 1. Repository integrity — PASS

- Branch `arena/15535ed2-skills-exchange`; HEAD `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7` — **identical**
  to the declared base.
- Nothing staged. 142 tracked files modified (+25,656 / −8,580), 213 untracked, 1 deleted.
- The single deletion, `app/src/main/java/com/example/data/remote/MoMoCollectionApi.kt`, is
  **pre-existing unrelated work** — documented in `CHANGELOG.md:460` ("four data classes removed"),
  and `INDEPENDENT_FINAL_VERIFICATION_REPORT.md:140` already notes `main` does not have it either.
- No previous work lost. Verified present: GAP-005 core (17 anchors), all 9 new tests, the
  `beforeDelete` hook (3 hits), the derived suite-count pin (6 hits), both earlier report files.

## 2. D1 activation — PASS

`functions/src/index.ts:2847-2856` captures `{present, value}` from `priorProvider` before mutation;
`:2882-2889` restores `updatedAt` inside the **same conditional write** (`FieldValue.delete()` when
absent); `:2897-2898` records the transition in the marker.

Verified empirically: populated → restored to sentinel; **absent → stays absent**; **null → stays null
and the field remains present** (three-way distinction intact); concurrent change preserved. Dedup
identity is stable across retries for both present and absent timestamps (1 marker, 1 marker).

## 3. D1 suspension — PARTIALLY VERIFIED (defect D-A)

`functions/src/index.ts:3279-3287` capture, `:3314-3319` restore, `:3327-3331` evidence — code is
correct and mirrors activation. Verified empirically: a `WORKER_SUSPENDED` resolution with a failing
audit restored `updatedAt` from `ORIGINAL` back to `ORIGINAL` and left the marker
`WORKER_SUSPEND`/`succeeded`.

**I corrected my own earlier claim.** The previous report said suspension had "no direct
end-to-end test". That was wrong: `E4` (`adminAuditFailSafe.test.mjs:752`) does drive
`resolveDispute` with `WORKER_SUSPENDED` and a failing audit, and `handlers.emulator.mjs:614`
exercises it under the emulator.

**The real gap:** `E4` asserts only the error message and the dispute status — it never asserts the
provider's `updatedAt`.

**Evidence — mutant B (remove the suspend-site restore only, leave activation intact):**

| Suite | Result |
|-------|--------|
| `reconciliationAndVersion` | 34 pass / **0 fail** |
| `adminAuditFailSafe` | 23 pass / **0 fail** |

57 tests, zero detect it. My earlier "six mutants killed" was true but **misleading**: the mutant
combined both call sites, so the activation tests killed it and the suspension gap stayed hidden.

**One precise correction (not applied):** add a test mirroring `E4` but asserting the provider
document, e.g. seed `providers[WORKER] = { isActivated: true, updatedAt: "ORIGINAL" }`, run
`resolveDispute` with `resolutionType: "WORKER_SUSPENDED"` against a failing `admin_audit`, then
assert `updatedAt === "ORIGINAL"` and `isActivated === true`. Confirm it fails against mutant B.

## 4. D2 — PASS

- Guard at `index.ts:2698-2704`, inside the callable (`isAdmin` check at `:2653`), using the Admin
  SDK — bypasses rules, so it is genuinely server-side.
- Checks `users/{uid}`, the correct identity collection.
- Ordering verified: `users` read at relative line 8 → throw at 9-10 → `writeIfUnchanged` at 25 →
  `recordAdminDecision` at 38. **Before any mutation and before any audit record.**
- Error is `not-found` with a clear message.
- Clients can only create their own `users/{uid}` (`firestore.rules:454` create clause is owner-only),
  so the check cannot be spoofed.
- Shared `writeIfUnchanged` untouched: `ref.create` still at `:5865`, still used by all three call
  sites, so the provider `create()` branch (S3) still works.

## 5. Worker identity lifecycle — PASS with one residual

- `users/{uid}` is created by the client at profile creation
  (`FirebaseService.kt:2243`) and by the server-side OTP path (`index.ts:5132`, `{merge: true}`) —
  so **every authenticated worker has one** before any KYC review can occur.
- A legitimate worker cannot exist without `users/{uid}`: authentication and the profile document
  precede KYC.
- Account deletion purges `users`, `worker_kyc` **and** `providers` together
  (`accountDeletion.ts:17,18,20`), so the normal path leaves no orphaned KYC.
- **Residual risk:** if a purge fails partway (documented at `accountDeletion.ts:3-4` as a real
  failure mode), `worker_kyc` could outlive `users`. That worker's reviews become unreachable
  (`not-found`). Direction is safe — no privilege is granted — but it is a support burden, not a
  security hole.
- **Legacy accounts:** no evidence of any `worker_kyc` record without a `users` record was found; I
  did not run a production query, so this is **NOT VERIFIED** rather than confirmed clean.

## 6. Test-quality review of the nine new tests — PASS

| Test | Genuinely occurs | Can pass vacuously |
|------|------------------|--------------------|
| S3e | yes — failed activation with a populated timestamp | no (2 unconditional asserts) |
| S3f | yes — absent timestamp | no (2 asserts) |
| S3g | yes — competing write via `afterWrite` hook | no (2 asserts) |
| S4 | yes — nonexistent worker | no (5 asserts) |
| S4b | yes — existing worker, no KYC row | no (3 asserts) |
| S4c | yes — 3 prior statuses, loop with per-iteration assert | no (2 asserts) |
| D3a / D3b | yes | no (3 / 7 asserts) |
| D3c | yes — audit **and** marker both fail | no (5 asserts) |

Zero conditional assertions guarding an assertion; zero `setTimeout` in any of the nine. The single
`if` inside D3c is the stub's collection filter, not an assertion guard.

## 7. Independent mutation results — 6 of 7 killed, 1 survives

| Mutant | Killed by |
|--------|-----------|
| A remove D1 at **both** sites | 5 failures (`S3e`, `S3f`, …) |
| **B remove D1 at suspend site only** | **NOTHING — 57 pass** ← defect D-A |
| C remove D2 guard | 1 failure (`S4`) |
| D blind restore | 5 failures |
| E blind delete | 1 failure (`S3b`) |
| F audit outside transaction | 1 failure |
| G silent marker failure | 2 failures (one in each suite) |

## 8. D3 — retracted correctly, PASS

All four `recordAuditReconciliation` calls (`:2765`, `:2891`, `:3321`, `:3380`) are inside `catch`
blocks — the marker is only attempted on the failure path. `markerWritten: false` returns honestly
(`:5799`) and both `compensationSummary` and `disputeAuditFailureMessage` branch on it. The caller
always receives an error, never `success`. The failure log (`:5790-5798`) records
`operation/entityType/entityId/actor/compensationStatus/externalEffectPossible/markerError` — no phone
numbers, names or free text; PII guard passes over 180 files.

**D3 is genuinely closed. No work required.**

## 9. Full regression — PASS

| Command | Result |
|---------|--------|
| `node --test test/callables/reconciliationAndVersion.test.mjs` | 34 / 34 |
| `node --test test/callables/adminAuditFailSafe.test.mjs` | 23 / 23 |
| `node --test test/fakeFirestoreConcurrency.test.mjs` | 5 / 5 |
| `npx mocha 'test/**/*.test.mjs'` | **1025 / 1025**, 0 fail, 0 skipped |
| `npx tsc --noEmit` | 0 errors |
| 9 project guards | 9 / 9 pass |
| `check_suite_counts --selftest` | OK |

No test-count pins were adjusted in this round.

## 10. Documentation accuracy — PASS

`ci.yml:76` pins 1025; `TEST_STRATEGY.md:14,53` say 1025 = 949 + 76; actual is 1025 = 949 + 76.
Compiled figures: docs say 6003 / 16001, actual is 6003 / 16001.

Historical reports were **not** retroactively inflated: `GAP5_FINAL_VERIFICATION_REPORT.md` still
records 1016 (correct for when it was written) and `GAP5_CORRECTION_REPORT.md` records 1025. The
distinction is preserved.

**One documentation defect (D-B):** `GAP5_CORRECTION_REPORT.md` §3 states the suspend-path restore
"shares its exact code shape with the activation path but is not directly covered by an end-to-end
test". That is wrong twice — the path *is* exercised by `E4`, and the honest statement is that it is
exercised but its `updatedAt` restoration is not asserted. Correct the wording when fixing D-A.

## 11. Emulator readiness — BLOCKED

**Blockers (exact):** no JDK (`java` absent) and no `firebase-tools` in either `node_modules`. The
Firestore emulator needs a JVM.

**Exact requirements, from CI:**
1. JDK 21 (`actions/setup-java@v4`, `java-version: "21"`; `ci.yml:158-161`).
2. `npm install --no-save --no-audit --no-fund firebase-tools@13` (`ci.yml:164`).
3. `firebase.json` already configures `emulators.firestore.port = 8080`,
   `storage.port = 9199`, `singleProjectMode: true`.
4. `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, `GCLOUD_PROJECT=demo-skills-exchange`,
   `FIREBASE_CONFIG={"projectId":"demo-skills-exchange"}` — the harness sets these itself
   (`handlers.emulator.mjs:12,18-20`).
5. Command: `npx firebase emulators:exec --config ../firebase.json --only firestore --project
   demo-skills-exchange "npm run test:handlers"`.
6. Fixtures needed for GAP5 (none exist today): a `users/{uid}`, a `worker_kyc/{uid}`, a writable
   `admin_audit`, and a way to make `admin_audit` fail (rules or a stub).

**Emulator coverage gap for GAP5:** `completeAuditReconciliation`, `reviewWorkerApplication` and
`setWorkerActivationStatus` are **not imported by `handlers.emulator.mjs` at all**. Only
`resolveDispute` is wrapped (L75), and its suspension test (L599-614) asserts the activation flag,
not `updatedAt`. So adding those three callables to the harness is a prerequisite, not just a fixture
change.

## 12. Fake Firestore timestamp fidelity

Verified against the installed SDK (`@google-cloud/firestore` 7.11.6):

- `serverTimestamp()` is stored by the fake as the **unresolved sentinel** — renders as `{}`, has no
  `toMillis()`. Real Firestore resolves it to a `Timestamp` at commit. **Tests can therefore only
  prove "restored to the previous value", never that a real timestamp was written.**
- `.get(field)` on a **missing** document returns `undefined` in both the fake and the real SDK
  (`document.js:389-392`: `protoField` returns `undefined` when `_fieldsProto` is undefined). The
  new `providerDoc.get("updatedAt")` call is safe without an `exists` guard.
- Versions are integers and `writeTime` is synthesised, not real `Timestamp` objects.

## 13. Remaining production risks

1. **D-A** — suspend-site D1 has no assertion-level coverage (test defect, not a production bug).
2. No emulator, staging or production verification of anything in GAP5.
3. Fake cannot represent a resolved server timestamp, so timestamp *values* are unverifiable here.
4. Partially-failed account purge could orphan a `worker_kyc` row; safe direction, support burden.
5. Legacy `worker_kyc` rows without `users` records: unverified (no production access).

## 14. Files changed

**None.** This round was read-only against the working tree. Throwaway copies under `/tmp` were used
for every mutation and were discarded. `prd.json` and `requirement_file.md` untouched.

---

## Classification summary

| Area | Status |
|------|--------|
| Repository integrity | **PASS** |
| D1 activation | **PASS** |
| D1 suspension | **PARTIALLY VERIFIED** (defect D-A) |
| D2 | **PASS** |
| Worker identity lifecycle | **PASS** (one residual, one NOT VERIFIED item) |
| New-test quality | **PASS** |
| Mutation review | **FAIL** — mutant B survives |
| D3 | **PASS** (correctly closed) |
| Full regression | **PASS** |
| Documentation | **PASS** with defect D-B (wording) |
| Emulator readiness | **BLOCKED** |
