# PR #176 — INDEPENDENT TECHNICAL REVIEW

**Reviewer role:** independent senior backend / Node.js testing / CI-CD / quality auditor
**Subject:** PR #176 — *fix(coverage): measure the pure-core suite; callables get their own gate*
**Review date:** 2026-12-03
**Method:** every claim re-derived from primary evidence (git objects, executed commands, live GitHub API). No conclusion in the implementation report was accepted without independent reproduction.

---

## 0. Headline

| | |
|---|---|
| **Decision** | **APPROVE FOR MERGE** — with 3 WARNINGs that must be tracked as follow-up work |
| Coverage regression genuinely fixed? | **Yes**, verified |
| Untested code hidden? | **No new hiding introduced**, but one pre-existing blind spot is far larger than the documentation conveys |
| Test protection weakened? | **No** — assertion counts identical, 700→700 tests, regression sensitivity independently re-proved |
| Merge status | **PR #176 is already MERGED** (`fc7f42d`); `main` is green |

> **Scope note the user must know:** the PR was merged before this review began. `origin/main` = `fc7f42d`, content-identical to the reviewed head `0727a8d` (verified: `git diff 0727a8d origin/main` is empty). This review therefore assesses **merged `main`**, and can no longer block the merge. Findings are reported as required follow-up, not as blocks.

---

## 1. GitHub state

| Check | Result | Evidence |
|---|---|---|
| PR identified | **PASS** | #176, base `main`, head branch `arena/15535ed2-skills-exchange` |
| Head commit reviewed | **PASS** | `0727a8ddefab31e87625a78dc3d566ebf3cdf877` |
| Head is what was merged | **PASS** | `git diff 0727a8d origin/main` → empty. Merge commit `fc7f42d` |
| Later commits invalidated reported results? | **PASS — no** | 4 commits on the branch after the first; CI re-run on **every** one |
| 11 CI checks on the exact head SHA | **PASS** | `0727a8d`: 11 pass / 0 fail (CI `47150495299`, Android `47150476944`) |
| Same checks on merged `main` | **PASS** | `fc7f42d`: CI `47151393822` success, Android `47151393814` success |
| Workflow commands match claims | **PASS** | `ci.yml:58` build → `:59` npm test → `:73` `# pass 700` → `:91` coverage → `:94-99` callables pinned 19 |

CI was verified on **four** distinct commits (`9f82d29`→ no run, see below; `aa56fbd`, `8b9e4ef`, `8bf53cd`, `0727a8d`) plus merged `main`. The reported results were not invalidated by any later commit.

### 1.1 Finding — CI did not run on the first push (WARNING, resolved)

The first push (`9f82d29`) produced **no CI run at all**. Cause: the branch was cut from `b578764`, which is content-identical to `2098b7d` but is **not its ancestor** (`2098b7d` is a squash of #175). `pull_request` workflows do not run when the merge ref cannot be built; GitHub reported `CONFLICTING`. Resolved by merging `main` (`aa56fbd`). **Disclosed honestly in the implementation report §12.** No action needed; recorded because "green CI" was briefly a run that never happened.

### 1.2 Deploy workflow fired on `main` (PASS — nothing deployed)

`Deploy` run `47151393445` executed on `main` and **succeeded**. Its deploy steps were **skipped**:

```
success  Refuse to deploy anything not reachable from main
success  Check the deploy credential is configured
skipped  Install firebase-tools
skipped  Prepare functions and secrets
skipped  Deploy
success  Report that nothing was deployed
```

**No production deployment occurred.** Confirmed at step level, not by inference.

---

## 2. Test architecture audit

| Requirement | Result | Evidence |
|---|---|---|
| Full suite = 700 tests | **PASS** | `npm test` → `# tests 700, # pass 700, # fail 0, # skipped 0, # cancelled 0, # todo 0` |
| 700 is the *pre-PR* number | **PASS** | `2098b7d`: 58 files / **700** `test()` decls. Merged: 58 files / **700** decls. Identical |
| Pure-core coverage measures compiled modules | **PASS** | `--test-coverage-include='lib/**/*.js'`; 51 rows, all `lib/*.js` |
| Callable suite runs all 19 | **PASS** | `npm run test:callables` → 19/19, 0 fail |
| Emulator suite runs its integration tests | **PASS** | 89 `test()` decls = CI pin 89; SOS 5 = pin 5 |
| Nothing silently skipped | **PASS** | `grep` for `test.skip`/`t.skip`/`.todo(`/env-gated skips → **zero hits** in all 58 files |
| Nothing duplicated | **PASS** | 681 + 19 = 700 exactly; a duplicate would break the 700 pin (proved in §5.3) |
| Every suite registered + count-pinned | **PASS** | `check_suite_counts` OK across 5 suites: 112/89/5/700/19 |
| Each test executed exactly once | **PASS** | Verified empirically, not by pattern reasoning (§2.1) |

### 2.1 Ownership verified empirically

A naive pattern check over-matched (Python `fnmatch` lets `*` cross `/`; shell globs do not). Rather than reason about it, I executed the real commands:

```
ls test/*.test.mjs | grep -c callables      → 0        # shell glob does not cross '/' — proven
npm test                → tests 700  pass 700  fail 0
npm run test:coverage   →            pass 681  fail 0
npm run test:callables  → tests 19   pass 19   fail 0
```

`681 + 19 = 700`, and the duplicate-detection proof in §5.3 confirms the arithmetic is load-bearing. **The single-ownership claim holds.**

### 2.2 Finding — `test/support/fakeFirestore.mjs` is matched by no script (WARNING, benign)

`npm test`'s glob `test/*.test.mjs` does not match the helper. Verified it contains **0** `test()` declarations, so nothing is silently unrun. Correct by construction, but the registration guard would not notice if a `test()` were added there.

---

## 3. Coverage integrity — the core of this review

| Requirement | Result | Evidence |
|---|---|---|
| Reported number reproduces | **PASS** | 98.47 / 90.49 / 98.12, exit 0 — reproduced independently |
| Thresholds unchanged | **PASS** | Literal `--test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90`; identical to `2098b7d` |
| Denominator inspected file-by-file | **PASS** | 51 measured / 55 compiled, enumerated |
| Absent modules explained | **PASS** | 4 named; cause verified, not asserted |
| Source maps handled consistently | **PASS** | No test imports `../src/*.ts` (0 files); 55 `.map` files, **0** with `sourcesContent` |
| Report measures code the tests execute | **PASS** | Every row is a module a `test/*.test.mjs` imports |
| Callables genuinely separate | **PASS** | `grep "lib/index"` in `test/*.test.mjs` → **no hit**; entry point loads only under callables/emulator |
| Emulator provides claimed protection | **PASS with caveat** | See §3.3 |

### 3.1 Denominator — exact accounting

**Measured: 51 of 55.** Absent, with verified cause:

| Module | Cause | Verified how |
|---|---|---|
| `index.js` | Loaded only by callables/emulator; never by `test/*.test.mjs` | `grep "lib/index" test/*.test.mjs` → empty |
| `collectionReservation.js` | Imported only by `handlers.emulator.mjs:54` | direct read of import site |
| `confirmationSuccess.js` | Only `handlers.emulator.mjs:56` | direct read |
| `confirmationUpdate.js` | Only `handlers.emulator.mjs:55` | direct read |

The 10 `lib/matching/*.js` modules **are** measured — they render as *nested* rows, which a flat grep misses. I verified `matching/geohash.js` at 98.78 / 84.31 / 100.00 as a sample.

### 3.2 Finding — **WARNING (significant): the 98.47% is computed over 59% of the code**

This is the most important quantitative finding of the review, and the implementation report does not state it.

I measured what the excluded entry point is worth:

```
lib/index.js                        5,378 lines
all other lib/*.js                  7,742 lines
→ index.js is 41.0% of all instrumented lines
```

And its actual coverage, under the only suite that loads it (callables):

```
#  index.js |  23.37 |  60.40 |  18.80 |
```

The whole-codebase figure, if everything is measured across all 700 tests:

```
node --test --experimental-test-coverage --test-coverage-include='lib/**/*.js' \
     test/*.test.mjs test/callables/*.test.mjs
→ # all files | 67.06 | 89.51 | 76.62 |      (700 tests, 0 fail)
```

**So the honest statement is: 98.47% over 59% of instrumented lines; 67.06% over all of them.**

Is this *concealment*? **No — but it is under-communicated.**

* In favour: the floor was never a whole-codebase target; `index.ts` was already outside it before #175; the architecture report §9 names all four absent modules and explicitly rejects a per-file exclusion when it fails ("none by configuration"); §11.2 discloses "the four modules have no coverage figure… no coverage is claimed for it"; `docs/qa/TEST_STRATEGY.md` §3 warns "Do not read 96% as 'the backend is 96% covered'".
* Against: the magnitude is nowhere stated. Neither `23.37%` nor `67.06%` appears in `COVERAGE_ARCHITECTURE_REPORT.md`. A reader who sees "98.47% line coverage" beside "90% floor" would reasonably conclude the backend is ~98% covered, when 41% of instrumented lines sit at 23%. §11.2 is the right disclosure but omits the two numbers that make it legible.

**Required follow-up (not a merge blocker):** add to `docs/qa/TEST_STRATEGY.md` §3 and `COVERAGE_ARCHITECTURE_REPORT.md` §11: "`index.js` is 41% of instrumented lines at 23.37% line coverage; whole-codebase coverage across all tests is 67.06% — the 98.47% floor describes the pure cores only."

### 3.3 Finding — emulator protection is real but not coverage-measured (WARNING, correctly disclosed)

The three emulator-only modules are genuinely exercised (call sites in `handlers.emulator.mjs`):

```
reserveCollectionTransaction    5 call sites
commitSuccessfulConfirmation    4
confirmationRevision            4
updateConfirmationIfUnchanged   6
```

but the emulator job runs **no coverage instrumentation**, so these modules have **no coverage figure**. The implementation report says exactly this ("proven behaviour, not coverage") — **honest**. The residual risk is that this protection is asserted, never measured; it would not notice a large drop in those paths. Acceptable, and correctly labelled.

### 3.4 Finding — `src/**/*.ts` include is a **trap**, independently confirmed (PASS)

The report's rejection of source-based coverage was independently reproduced and is **more damning than stated**:

```
node --test --experimental-test-coverage --test-coverage-include='src/**/*.ts' test/*.test.mjs
→ rows matching .ts: 0
→ # all files | 100.00 | 100.00 | 100.00 |
```

**Zero files measured, 100% reported.** This is a vacuous-perfect result: a gate configured that way would pass forever while measuring nothing. The report's claim that `.ts` and `.js` are independent rows (not remapped) is consistent with `0` of 55 maps carrying `sourcesContent`, which prevents any remap. Node does not remap here. **The choice of compiled-code coverage is correct.**

---

## 4. Regression protection — independently re-proved

I restored each genuine defect myself, rebuilt, ran, and reverted. **No defect was taken on trust.**

### 4.1 Guarantor reuse — PASS

Defect A restored in `loadPriorGuarantors` (`src/index.ts:3148`): chunked `where("ninFingerprintHash","in",chunk)` → `db.collection("guarantors").limit(500).get()`.

```
# tests 6   # pass 1   # fail 5
not ok 1 - reuse is refused even when the reused records sit past the old 500-record cap
not ok 2 - the query path reads every reused record, not a truncated prefix
not ok 3 - the guarantor reads carry no arbitrary collection-wide cap
not ok 5 - a legacy record with no fingerprint hash is still matched by its plaintext NIN
not ok 6 - the refusal names no identity number in its message
```

### 4.2 Safety metrics — PASS

Defect C restored: server-side time window + `orderBy` + row cap → `db.collection("sosIncidents").limit(500).get()`.

```
# tests 7   # pass 3   # fail 4
not ok 1 - the query is bounded by a server-side time window, not an in-memory filter over the newest rows
not ok 2 - more than 500 incidents in the window are all counted, not the newest 500
not ok 3 - unacknowledged incidents outside a newest-N window are still reported
not ok 5 - exceeding the row cap is refused rather than answered from a partial read
```

### 4.3 KYC queue ordering — PASS

Defect B restored: removed `.orderBy("submittedAt","asc")` from the `guarantor_submissions` read.

```
# tests 6   # pass 3   # fail 3
not ok 1 - the oldest outstanding submission is returned even when newer ones crowd the queue
not ok 2 - the submissions read is ordered by submittedAt ascending on the server
not ok 3 - the most urgent submission is still found when it sits past a full page of newer rows
```

### 4.4 Firestore index guard — PASS

Removed one required composite index (`refunds`: `jobId+status+createdAt`) from `firestore.indexes.json`:

```
functions/src/index.ts:1661 refunds: query filters ["jobId","status"] and orders by "createdAt"
— needs a composite index on jobId+status+createdAt, and firestore.indexes.json declares none for it
check_firestore_indexes: 1 problem(s); 9 queries need a composite index, 8 declared
```

The guard names the exact source line and the missing key. Restored → OK (9/9).

### 4.5 Refund gap — PASS (still explicitly BLOCKED)

`REGRESSION_HARDENING_REPORT.md:30` → `### TASK 2 — Refund history completeness: BLOCKED`; `src/index.ts:3955` → `const REFUNDS_ENABLED = false;`; report §11.1 repeats BLOCKED. **Not silently completed.**

### 4.6 Test files unweakened — PASS

Assertion counts before (`2098b7d`) vs after, for the three moved files:

| File | before | after |
|---|---|---|
| `guarantorQueueUrgency` | 15 | **15** |
| `guarantorReuseCompleteness` | 16 | **16** |
| `safetyMetricsCompleteness` | 22 | **22** |

The complete diff of all three moved files is **7 insertions / 7 deletions, all import-path rewrites** (`./support/` → `../support/`, `../lib/` → `../../lib/`). No assertion, no fixture, no input changed.

---

## 5. Guard audit — attacked, not read

I attempted to defeat each guard. Results:

| # | Attack | Detected? |
|---|---|---|
| 5.1 | Point `test:coverage` at a subset of files | **PASS** — names all 54 unmeasured files |
| 5.2 | `test:callables` glob matches nothing | **PASS** — "the glob is stale" |
| 5.3 | Duplicate a test into `test/` **and** `test/callables/` | **PASS** (by `check_suite_counts`) — `706 ≠ 700` and `687 ≠ 681` |
| 5.4 | CI pin changed 19 → 18 | **PASS** — "ci.yml pins 18 but … has 19" |
| 5.5 | CI pin deleted entirely | **PASS** — "no longer pins a count … restore the tripwire pinning 19" |
| 5.6 | Doc row corrupted to 999 | **PASS** — "quoted as 999 tests but the suite holds 681" |
| 5.7 | Doc row retargeted to a non-existent suite | **PASS** — "…which does not exist — the check would pass without checking anything" |
| 5.8 | Remove `test:callables` from **`npm test`** | **FAIL — not detected** (§5.1) |
| 5.9 | Remove the callables step from **CI** | **FAIL — not detected** (§5.2) |
| 5.10 | Test file in `test/deep/` (no glob reaches it) | **FAIL — not detected** (§5.3) |

### 5.1 Finding — **FAIL: the ownership check cannot see `test/callables/`**

`scripts/check_test_registration.mjs:82-88` builds `onDisk` with a **non-recursive** `fs.readdirSync(testDir)`:

```js
const onDisk = fs.existsSync(testDir)
  ? fs.readdirSync(testDir).filter(n => n.endsWith(".mjs")).map(...)
```

Verified at runtime: `onDisk` = 57 entries, `includes callables? false`, while `test/callables/` holds 3 files. **The three files the guard exists to police are the three it cannot see.**

Concrete consequence — with `test:callables` removed from `npm test` **and** its step removed from CI:

```
check_test_registration   → PASSES   (defect NOT caught)
check_suite_counts        → fails    (caught, via the 700 pin)
```

A 19-test regression suite containing the guarantor-reuse, safety-metrics and queue-ordering proofs could stop executing in both local and CI runs with the registration guard green. The only thing that catches it is the separate count pin — defence that exists, but not the defence the guard claims.

**Required correction:** recurse in `onDisk` (e.g. include `test/callables/*.mjs`), and add a `--selftest` case asserting that a callables file owned by no script is refused. Today's selftest only exercises `test/a`, `test/b`, `test/orphan` — flat fixtures, which is why it passes.

### 5.2 Finding — **FAIL: "CI runs every gate" is false for `test:callables`**

`check_test_registration.mjs` gate list:

```js
const gates = ["npm test", "npm run test:coverage", "npm run test:handlers"];
if (typeof scripts["test:sos"] === "string") gates.push("npm run test:sos");
```

`npm run test:callables` was **never added**. Verified: deleting the "Callable regression suite" step from `ci.yml` leaves the guard **passing**, while its success message still reads *"and CI runs every gate."* The message asserts a property the code does not check.

**Required correction:** push `"npm run test:callables"` into `gates` when `scripts["test:callables"]` exists, plus a selftest case that removes it from the fixture workflow and expects failure.

### 5.3 Finding — **WARNING: `test/deep/` is invisible to both guards** (pre-existing class)

A test placed in `test/deep/` is matched by no script glob and reported by neither guard. Such a file **is** picked up by `node --test`'s auto-discovery (it contributed 3 failures when I planted a deliberately-failing one), so it cannot hide silently in `npm test` — but it escapes both guards. Same root cause as §5.1 (non-recursive scans). Low severity; fix together with §5.1.

### 5.4 Guards that are genuinely load-bearing — PASS

`check_suite_counts` performed correctly on **all five** negative tests (5.3–5.7), in both directions (pin too high, pin absent), and its doc-row check now fails on a dangling suite name. This guard is real, not decorative. `check_test_registration`'s coverage-set rule (5.1) and stale-glob rule (5.2) are also real.

---

## 6. Production and security review

| Requirement | Result | Evidence |
|---|---|---|
| No production business logic changed | **PASS** | `git diff 2098b7d origin/main -- functions/src/` → **empty**; `index.ts` sha256 `8a58377c…` |
| Firestore rules not weakened | **PASS** | `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json` → no diff |
| No secrets introduced | **PASS** | Scan of added lines for key/secret/password/token/private-key → none |
| No auth/payment/dispatch/database change | **PASS** | Same empty `src/` diff; all changes confined to tests, guards, CI, docs |
| No production deployment | **PASS** | Deploy run `47151393445`: deploy steps `skipped`, "Report that nothing was deployed" |

Diff is **21 files**: 9 documentation, 2 guard scripts, 1 CI workflow, 1 `package.json`, 3 moved tests, 5 one-line import rewrites. Nothing else.

---

## 7. Additional observations (informational)

**7.1 The compiled-artifact dependency is a real operational hazard (NOT VERIFIED in CI, sound by construction).**
While auditing I restored `src/index.ts` but initially forgot to rebuild `lib/`. `npm test` then reported **3 failures** (`# pass 697`) even though `src` was correct — because tests import the *compiled* artifact. This is the architecture's intended behaviour (tests exercise what production runs) but it means a stale `lib/` yields confidently wrong results. In CI this cannot happen: `ci.yml:58` runs `npm run build` **before** `:59 npm test`, and `lib/` is untracked (0 tracked files), so it is always freshly compiled. **Correct in CI; dangerous locally.** Worth a README note: "run `npm run build` before `npm test` when you have edited `src/`."

**7.2 Stale figures in `docs/qa/TEST_STRATEGY.md` §3 (WARNING).**
The paragraph that correctly warns readers not to over-read the number contains three numbers that no longer match reality:

| Claim in doc | Actual | Note |
|---|---|---|
| "`lib/index.js` (the **3 000-line** callable entrypoint)" | **6,419** source lines / 5,378 compiled | wrong by >2× |
| "Measured on 2026-11-20 … **96.38 / 85.94 / 96.81**" | **98.47 / 90.49 / 98.12** | superseded by this PR |
| "exercised by **19 handler tests**, not measured on its own" | **89** handler tests | mixes it up with the 19 *callable* tests |

The doc's *warning* is sound; its *numbers* are stale. Since the PR's whole subject is coverage accuracy, these should be corrected.

**7.3 CI coverage percentage — NOT VERIFIED at the percentage level.**
I confirmed every CI **step** succeeded on `main` (`47151393822`: `Run npm test` ✓, `Repeat the unit suite three times` ✓, `Run npm run test:coverage` ✓, `Callable regression suite` ✓). I could **not** read the log body — `gh run view --log` returns 258 bytes (sandbox egress block). Therefore **CI's own printed percentage is not independently confirmed**; only the local 98.47/90.49/98.12 is. This is a limitation of my environment, stated rather than papered over.

---

## 8. Finding summary

| # | Class | Finding |
|---|---|---|
| 2.2 | WARNING | `test/support/fakeFirestore.mjs` matched by no script (benign: 0 tests) |
| 3.2 | **WARNING (significant)** | 98.47% covers 59% of instrumented lines; `index.js` (41% of lines) is at **23.37%**; whole-codebase is **67.06%**. Disclosed qualitatively, never quantified |
| 3.3 | WARNING | Emulator-only modules exercised but never coverage-measured (correctly labelled) |
| 5.1 | **FAIL** | `check_test_registration` cannot see `test/callables/` (non-recursive scan) — the 19-test suite can lose its owner and the guard stays green |
| 5.2 | **FAIL** | `check_test_registration`'s "CI runs every gate" omits `test:callables` — deleting the CI step is undetected |
| 5.3 | WARNING | `test/deep/` invisible to both guards (same root cause as 5.1) |
| 7.1 | WARNING | Stale `lib/` yields wrong results locally (sound in CI: build precedes test) |
| 7.2 | WARNING | `TEST_STRATEGY.md` §3: 3 000→6,419 lines; 96.38→98.47; "19 handler tests"→89 |
| 7.3 | NOT VERIFIED | CI's printed coverage % (log unreadable; steps confirmed green) |

**Nothing failed on the substance the PR set out to fix.** Both FAILs are in a *guard*, not in the coverage architecture, the test suite, or production code — and a second guard (`check_suite_counts`) independently catches the scenario §5.1/§5.2 would miss. That is why the decision is not REQUEST CHANGES on the delivery, but the guard defects are real and must be fixed.

---

## 9. Final decision

### **APPROVE FOR MERGE** — with required follow-up

The PR is **already merged** (`fc7f42d`), and `main` is green. Assessed on its merits:

**It genuinely fixes the regression.** The 60.43%/exit-1 failure is gone (98.47%, exit 0), thresholds are byte-identically 90/80/90, there are no exclusion flags, and the root cause — one entry-point load dragging ~40 modules into the denominator — was correctly diagnosed and independently reproduced (30.26% vs 100.00% on a single variable; and the `src/**/*.ts` alternative shown to report **100% over zero measured files**).

**It does not hide code it was hiding before.** All four absent modules were absent before #175 too, are named individually, and the report explicitly rejects per-file exclusion even when that would have "passed". Production source is byte-identical.

**It does not weaken protection.** 700 → 700 tests, 58 → 58 files, assertion counts identical, and all three regression suites plus the index guard independently proven to fail when the genuine defect returns (5/6, 4/7, 3/6).

**Two guard defects must be fixed next**, not because the architecture is wrong but because the guard that is supposed to police it cannot see the directory it polices:

1. `scripts/check_test_registration.mjs:82-88` — make `onDisk` recursive; add a selftest case for an unowned callables file.
2. `scripts/check_test_registration.mjs` (gate list) — add `"npm run test:callables"`; add a selftest that deletes it from the fixture workflow and expects failure.

And one documentation debt with material risk of misleading a reader:

3. State the magnitude: `index.js` is 41% of instrumented lines at 23.37%; whole-codebase coverage is 67.06%. Correct the three stale figures in `TEST_STRATEGY.md` §3.

Until (3) is done, a reader who sees "98.47%" next to "90% floor" will over-trust the number. The implementation report is candid that the entry point is unmeasured — it is not candid about *how much* that is worth.

---

## 10. Reviewer declaration

* I changed **no** production code, **no** test, **no** guard, and **no** workflow as a lasting change.
* All experiments were performed in the working tree and **reverted**; final `git status` is **clean** at `fc7f42d`, `functions/src/index.ts` restored to sha256 `8a58377c474df5b9878d20b35328ba9a9f23020087aeb628285e558670b10cf3`, and `package.json` / `ci.yml` / `firestore.indexes.json` diff empty against `origin/main`.
* I did not merge, deploy, force-push, or alter PR #176.
* One audit error of mine is disclosed rather than hidden: I briefly reported 3 persistent failures caused by my own failure to rebuild `lib/` after restoring `src/` — not a defect in the PR (§7.1).
