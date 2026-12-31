# PR #177 — INDEPENDENT REVIEW

**PR:** [#177](https://github.com/oloyaisaac/skills-exchange/pull/177) — *test(guards): recursive discovery, derived CI gates, 23 negative tests, truthful coverage (R16)*
**Reported final commit:** `1ddda32fcacdf1ff34caafcc347752e570531eb3`
**Reviewed:** the actual PR head, from a clean local checkout at exactly `1ddda32`
**Review date:** 2026-12-03
**Method:** every claim re-derived from primary evidence — reading the source, executing the commands, mutating a scratch copy of the tree to attack each guard, then restoring. No conclusion from the implementation report was accepted without independent reproduction.

---

## 1. Decision

### **APPROVE WITH CONDITIONS**

The implementation is **substantively correct**. Every objective in the assignment is met, the four coverage figures reproduce exactly, all three regression defects are still caught for the intended reasons, no production code was touched, and CI is green on the exact head. The conditions below are hardening items, not delivery defects.

**Critical finding that changes the review framing:** PR #177 is **already MERGED** (`origin/main` = `1045442`, merged 2026-12-03T17:08:29Z by `oloyaisaac`). This review can no longer block a merge. It is presented as a post-merge audit, and CI is green on merged `main` as well.

**Conditions (all non-blocking, none affects correctness of what shipped):**

| # | Condition | Severity |
|---|---|---|
| C1 | Guard reads `ci.yml` as **text**, so `if: false` / a commented-out step disables the callable gate while **all three guards stay green** | HIGH |
| C2 | `HELPER_DIRS = ["test/support/"]` is exempt from ownership, so a real test placed there is **silently never executed** and no guard reports it | MEDIUM |
| C3 | Docs pair `5,378` (wc-line count) with `13,175` (`split` count); the consistent pair is **5,379 / 13,175** | LOW |

---

## 2. Verification of the PR identity

| Check | Result | Evidence |
|---|---|---|
| PR identified | **PASS** | #177, base `main`, head `arena/15535ed2-skills-exchange` |
| Head commit | **PASS** | `1ddda32fcacdf1ff34caafcc347752e570531eb3` |
| Local checkout is that head | **PASS** | `git rev-parse --short HEAD` → `1ddda32`; `git status` clean |
| Head is what was merged | **PASS** | `git diff --stat 1ddda32 origin/main` → **empty**; merge commit `1045442` (squash) |
| Based on current `main` | **PASS** | merge base is `fc7f42d`; the branch merged `origin/main` in rather than force-pushing |
| Later commits invalidated results | **PASS — no** | 3 commits on the branch; CI re-run on each |

---

## 3. Critical findings

### 3.1 CI registration is verified by text substring, so a dead step passes (C1) — HIGH

`scripts/check_test_registration.mjs:254-267` reads `ci.yml` and asserts `ci.includes("npm run test:callables")`:

```js
const ci = fs.readFileSync(ciPath, "utf8");
const gates = RUNNERS.filter(...).map((e) => e.script === "test" ? "npm test" : `npm run ${e.script}`);
for (const command of gates) {
  if (!ci.includes(command)) found.push(`CI never runs \`${command}\` …`);
}
```

This is a **substring test on raw YAML text**, not a parse of the workflow. I reproduced three variants:

| Attack on `.github/workflows/ci.yml` | `check_test_registration` | `check_suite_counts` | `check_guard_wiring` |
|---|---|---|---|
| Delete the callable step entirely | **FAILS** ✅ | fails ✅ | — |
| Comment out the step (text remains) | **PASSES** ❌ | fails ✅ | **PASSES** ❌ |
| Add `if: false` to the step (text intact) | **PASSES** ❌ | **PASSES** ❌ | **PASSES** ❌ |

The `if: false` case is the dangerous one: **all three guards pass** while the dedicated callable gate never runs.

**Mitigation that limits the blast radius (verified):** `npm test` still runs `test/callables/*.test.mjs`
(`functions/package.json`: `"test": "npm run test:fresh && node --test test/*.test.mjs test/callables/*.test.mjs"`),
and CI runs `npm test` unconditionally. So with the dedicated step disabled the **19 tests still execute** —
what is lost is the *pinned-count tripwire* (`grep -qx "# pass 19"`), not execution. That is why this is HIGH
rather than CRITICAL: the regression tests keep running, but the protection against that suite silently
becoming empty is gone.

**Required correction:** parse the workflow (e.g. `js-yaml`) and assert an *enabled* step whose `run` invokes
the gate, or at minimum reject a gate line preceded by `if:` on the same step block. Add a selftest case for
`if: false`.

### 3.2 A test in `test/support/` is unowned, unexecuted and unreported (C2) — MEDIUM

`scripts/check_test_registration.mjs:69,206`:

```js
const HELPER_DIRS = ["test/support/"];
...
if (HELPER_DIRS.some((dir) => file.startsWith(dir))) continue;
```

The exemption is narrow and correct for its purpose (`fakeFirestore.mjs` contains **0** `test()` declarations,
verified). But it is keyed on the *directory*, not on the file. I placed a genuine failing test there:

```
$ cat functions/test/support/sneaky.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
test("sneaky test that would FAIL if executed", () => { assert.equal(1, 2); });

$ npm test
  # pass 700    # fail 0          ← not executed (glob is test/*.test.mjs)
$ node scripts/check_test_registration.mjs
  exit=0                          ← not reported
```

A test that never runs and is never flagged is exactly the defect this guard exists to prevent — reintroduced
through the helper directory. Bounded (nobody puts suites in `support/` today) but real.

**Required correction:** exempt by *file* (`test/support/fakeFirestore.mjs`) or, better, exempt directories only
when they contain no `.test.mjs`; add a selftest case.

---

## 4. High-priority findings

| # | Finding | Evidence |
|---|---|---|
| H1 | **Coverage docs pair inconsistent line counts.** `docs/qa/TEST_STRATEGY.md:86,161`, `COVERAGE_ARCHITECTURE_REPORT.md:178`, `TEST_GUARD_HARDENING_REPORT.md:270` all state *"5,378 of 13,175"*. Measured: `wc -l lib/index.js` = **5,378**; `split("\n").length` = **5,379**; sum of other files (split) = **7,796**; so `13,175 = 5,379 + 7,796`. The numerator is a newline count, the denominator a line count. The **ratio is 40.8 % either way**, so no conclusion changes. `report_coverage_transparency.mjs` itself correctly prints **5,379 / 13,175 (40.8 %)** — the script is right, the prose is internally inconsistent. | reproduced below |
| H2 | **CI cannot verify its own percentages.** `gh run view <id> --log` returns 258 bytes (`results-receiver.actions.githubusercontent.com` blocked by sandbox egress). CI's printed coverage figures are **not independently retrievable**; only step-level outcomes are. The report states this honestly rather than claiming otherwise. | §8 |

---

## 5. Medium / low findings

| # | Severity | Finding |
|---|---|---|
| M1 | MEDIUM | A `test.*` script whose `node --test` command names **no** `test/…` token is skipped entirely by the unknown-suite rule (`filesFor` returns `[]`, and the loop `continue`s on `=== null` only). A suite invoked by a path outside `test/` would not be policed. Hypothetical today. |
| L1 | LOW | `check_suite_counts` selftest case 4 ("duplicated test declaration") appends to `guarantorQueueUrgency.test.mjs`; the expected needle is `ci.yml pins 19`, which is also what a *count* error produces. The needle does not distinguish "duplicate" from "wrong pin". A sharper needle (e.g. the computed 20 vs pinned 19) would make the reason unambiguous. |
| L2 | LOW | Assignment brief transposed the coverage columns ("98.47 % line, 90.49 % **function**, 98.12 % **branch**"). Node's header is `# file | line % | branch % | funcs %`, so the correct reading is **line 98.47 / branch 90.49 / function 98.12**. The implementation identified this correctly; the brief is the error, noted so it is not propagated. |

---

## 6. Objective-by-objective results

### 6.1 Recursive test registration — **PASS**

`walk()` (`scripts/check_test_registration.mjs:78-95`) recurses on `entry.isDirectory()`. Verified at four depths:

```
depth test/a             -> 1 finding, named test/a/deep.test.mjs
depth test/a/b           -> 1 finding, named test/a/b/deep.test.mjs
depth test/a/b/c         -> 1 finding, named test/a/b/c/deep.test.mjs
depth test/a/b/c/d       -> 1 finding, named test/a/b/c/d/deep.test.mjs
```

| Requirement | Result |
|---|---|
| Genuinely recursive | **PASS** — 4 depths |
| Nested files cannot escape | **PASS** |
| Missing directory detected | **PASS** — `no functions/test directory — there is nothing to run and nothing to police` |
| Unknown suites rejected | **PASS** — `test:rogue runs test files but is not registered with this guard` |
| Duplicate basenames detected | **PASS** — `pricing.test.mjs appears at test/callables/pricing.test.mjs and test/pricing.test.mjs — a test copied between suites runs twice` |
| Umbrella inclusion modelled correctly | **PASS** — see 6.1.1 |
| No dependence on today's filenames | **PASS** — see 6.1.2 |

**6.1.1 The umbrella model is factually correct, and the previous rule was wrong.** `npm test` runs
`test/*.test.mjs` **and** `test/callables/*.test.mjs` (55 + 3 = 58 files, 700 tests), while `test:callables`
re-runs those 3 as a focused pinned gate (19). "Exactly one script per file" was therefore false about the
real architecture. Ownership is now declared (`owns`/`includes`) and never inferred. Grafting a flat test
into `test:sos` is caught as a scope violation:

```
test:sos runs test/pricing.test.mjs, which is outside its declared scope
(test/sosDispatchTrigger.emulator.mjs) — register the scope deliberately
```

**6.1.2 No hardcoded filenames.** The only literal filenames are the two legitimate single-file suites
(`test/handlers.emulator.mjs`, `test/sosDispatchTrigger.emulator.mjs`) and two fixture strings inside the
selftest (`pricing.test.mjs` at lines 402, 451 — fixture data, not guard logic). No current test name appears
in guard logic. Strongest proof: I added a **brand-new** suite the guard had never seen —

```
functions/test/integration/foo.test.mjs, plus { script: "test:integration", owns: ["test/integration/*.test.mjs"] }

→ first, folded into test:callables' glob:
  "test:callables runs test/integration/foo.test.mjs, which is outside its declared scope"
→ then, given its own registry entry:
  "CI never runs `npm run test:integration` — a gate the pipeline does not run is a suggestion, not a gate"
```

One registry line was enough, and the guard **automatically demanded the CI gate** for a suite it had never
seen. That is the guard working as designed, not matching a list.

### 6.2 CI gate registration — **PASS with the C1 caveat**

| Requirement | Result |
|---|---|
| Reads the actual workflow file | **PASS** — `.github/workflows/ci.yml:254` |
| `test:callables` required | **PASS** |
| Removing the callable gate fails | **PASS** — `CI never runs \`npm run test:callables\`` |
| Renaming a script cannot bypass | **PASS** — rename to `test:callable` yields **two** errors: `test:callable runs test files but is not registered` **and** `functions/package.json has no \`node --test\` test:callables script` |
| Not merely two hardcoded lists | **PARTIAL** — the *gate list* is derived from `RUNNERS` (good), but the *workflow check* is a text substring (C1) |

### 6.3 Suite-count guard — **PASS**

`check(tree)` at `scripts/check_suite_counts.mjs:160` resets `root` and `errors` per call (no state leak) and
is driven against the real repository by `check(repoRoot)` at line 397. The faithful-fixture precondition is
enforced (lines 333-338), so no case can pass vacuously.

Anti-vacuity proof — I injected an impossible expected needle into case 2:

```
$ <expectFail(..., "THIS STRING CANNOT APPEAR")>
check_suite_counts selftest FAILED:
  - 2 missing suite-count pin: failed for the wrong reason (expected "THIS STRING CANNOT APPEAR",
    got: ci.yml no longer pins a count …)
```

The harness genuinely distinguishes reasons. Same injection against the registration guard also failed
correctly. Five cases, all firing for their intended cause; see L1 for one imprecise needle.

### 6.4 Coverage transparency — **PASS (all four figures reproduced exactly)**

| Metric | Reported | Measured | Result |
|---|---|---|---|
| Pure-core line / branch / function | 98.47 / 90.49 / 98.12 | **98.47 / 90.49 / 98.12** | **PASS** |
| `lib/index.js` line | 23.37 | **23.37** (branch 60.40, func 18.80) | **PASS** |
| Whole codebase line | 67.06 | **67.06** (branch 89.51, func 76.62, 700 tests) | **PASS** |
| `index.js` share | 5,378 of 13,175 | 5,378 `wc` / 5,379 `split` of 13,175 | **PASS with H1** |

Commands (from `functions/`):

```
npm run test:coverage                                        → 98.47 | 90.49 | 98.12   (681 pass, 0 fail)
node --test --experimental-test-coverage \
  --test-coverage-include='lib/index.js' test/callables/*.test.mjs
                                                             → index.js 23.37 | 60.40 | 18.80
node --test --experimental-test-coverage \
  --test-coverage-include='lib/**/*.js' test/*.test.mjs test/callables/*.test.mjs
                                                             → 67.06 | 89.51 | 76.62   (700 pass, 0 fail)
```

Denominator consistency verified: the pure-core gate measures `test/*.test.mjs` only and excludes
`lib/index.js` (never loaded by those files); the callable suite is where `index.js` loads; the emulator
suites collect nothing and the docs say so explicitly (`TEST_STRATEGY.md:82` `**not collected**`,
`COVERAGE_ARCHITECTURE_REPORT.md:104` "makes no coverage claim"). The report distinguishes A/B/C/D clearly
and states *"Read A as 'the pure cores are 98.47 % covered', never as 'the backend is'"*. Thresholds unchanged
at `90/80/90`; zero `--test-coverage-exclude`.

### 6.5 Build freshness — **PASS**

| Requirement | Result | Evidence |
|---|---|---|
| Edit `.ts` without rebuild → fail | **PASS** | `lib/index.js is older than src/index.ts … run \`npm run build\`` → `npm test` exit **1**, 0 test lines printed |
| Rebuild → pass | **PASS** | `check_build_freshness: OK` → `# pass 700`, exit 0 |
| All relevant scripts invoke it | **PASS** | all five of `test`, `test:coverage`, `test:callables`, `test:handlers`, `test:sos` |
| Does **not** rebuild automatically | **PASS** | `lib/index.js` mtime unchanged (1796317956 → 1796317956) across a failing run |
| CI builds before testing | **PASS** | `ci.yml` step order: `npm run build` → `check_build_freshness` → `npm test` → `test:coverage` → transparency → `test:callables` |
| `lib/` not committed | **PASS** | `git ls-files functions/lib` → **0**; `lib/` is gitignored |

### 6.6 Regression protection — **PASS**

Each defect restored in `functions/src/index.ts`, rebuilt, run, restored (`sha256` `8a58377c…` before and after):

| Defect | Result | Failure kind |
|---|---|---|
| A — guarantor reuse (unscoped `limit(500)`) | **6 tests, 1 pass, 5 fail** | `AssertionError` (`expected: false, actual: true`) |
| B — KYC queue ordering (no `orderBy`) | **6 tests, 3 pass, 3 fail** | `AssertionError` |
| C — safety metrics (unbounded-in-time read) | **7 tests, 3 pass, 4 fail** | `AssertionError` |

Failures name the intended behaviour, e.g. *"reuse is refused even when the reused records sit past the old
500-record cap"*, *"the submissions read is ordered by submittedAt ascending on the server"*, *"the query is
bounded by a server-side time window"*. None is a setup or import error.

Firestore index guard: `OK (9 queries need a composite index, all covered; 9 declared, all needed)`; removing
one required index yields `9 queries need a composite index, 8 declared`.

**Refund:** `REGRESSION_HARDENING_REPORT.md:30` — `### TASK 2 — Refund history completeness: BLOCKED`;
`functions/src/index.ts:3955` — `const REFUNDS_ENABLED = false;`. No document claims it complete. **PASS.**

### 6.7 Git and scope — **PASS**

`git diff --stat fc7f42d origin/main` → 16 files, all test infrastructure, guards, CI and documentation:

```
.github/workflows/ci.yml                 |  13 +
scripts/check_build_freshness.mjs        | 166 +++   (new)
scripts/check_suite_counts.mjs           | 147 +++
scripts/check_test_registration.mjs      | 518 +++
scripts/report_coverage_transparency.mjs | 127 +++   (new)
functions/package.json                   |  11 +-
docs/…, audit/REVIEW_INDEX.md, *.md      | docs
```

| Requirement | Result |
|---|---|
| No production source changed | **PASS** — `git diff functions/src/` empty; `index.ts` sha256 `8a58377c…` |
| No rules / indexes / auth / payment changed | **PASS** — `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`, `rules-test/` all empty diff |
| `prd.json`, `requirement_file.md` preserved | **PASS** — both `UNCHANGED` |
| No secrets introduced | **PASS** — scanned added lines for keys/passwords/private keys: none |
| No production deployment | **PASS** — Deploy run `47158943327` on merged `main`: `Install firebase-tools`, `Prepare functions and secrets`, `Deploy` all **skipped**; "Report that nothing was deployed" succeeded |

---

## 7. Full test results (executed locally, from `functions/`)

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | clean |
| `npm test` ×3 | 0 | **700 / 700 / 700**, 0 fail, 0 skipped — deterministic |
| `npm run test:coverage` | 0 | 681 pass, 0 fail; **98.47 / 90.49 / 98.12** |
| `npm run test:callables` | 0 | **19 / 19** |
| `npm run test:fresh` | 0 | freshness OK |
| all `scripts/check_*.mjs` | — | green except `check_lint_report` |
| all selftests | 0 | **60 run, 0 failed** |

Inventory: 55 `test/*.test.mjs` + 3 `test/callables/*.test.mjs` = 58 files, **700** `test()` declarations,
matching 700 executed and the CI pin. Nothing duplicated, nothing omitted.

`check_lint_report` red is **pre-existing and environmental**: `Lint report not found at
app/build/reports/lint-results-debug.xml. Run ./gradlew :app:lintDebug` — this sandbox has no JVM. It is
unchanged by this PR.

---

## 8. CI evidence

**On the exact PR head `1ddda32`** — **11 / 11 checks pass, 0 non-pass**:

| Check | Result | Run |
|---|---|---|
| Backend build and tests | pass | `47157956826` |
| Backend handler tests (Firestore emulator) | pass | `47157956826` |
| Firestore rules tests (emulator) | pass | `47157956826` |
| SOS dispatch trigger (emulator) | pass | `47157956826` |
| Auth emulator (OTP → real UID) | pass | `47157956826` |
| Documentation checks | pass | `47157956826` |
| Secret scan | pass | `47157956826` |
| Supply chain (SBOM, licences, hygiene) | pass | `47157956826` |
| Compile and unit tests | pass | `47157956771` |
| Release build (R8 + shrink) | pass | `47157956771` |
| CodeRabbit | pass | — |

**On merged `main` `1045442`** — CI `47158943334` success, Android `47158943360` success, Deploy
`47158943327` success with every deploy step skipped.

Step-level confirmation that the new work actually ran in CI:

```
success  Run npm run build
success  Run node ../scripts/check_build_freshness.mjs
success  Run npm run test:coverage
success  Coverage transparency (pure-core vs callable vs whole codebase)
success  Run node scripts/check_suite_counts.mjs --selftest
success  Run node scripts/check_build_freshness.mjs --selftest
```

### 8.1 What could not be verified, and exactly why

| Item | Reason |
|---|---|
| **CI's printed coverage percentages** | `gh run view <id> --log` fails: `Get "https://results-receiver.actions.githubusercontent.com/…"` — blocked by sandbox egress (258 bytes returned). Step outcomes are retrievable; log bodies are not. CI's percentages are therefore **not** independently confirmed. The local figures in §6.4 were measured here and match the report. |
| **Emulator suites executed locally** | No JVM in this sandbox (Firestore emulator requires it). Their pass status is taken from GitHub's step outcomes, and their workflow command was inspected, not executed. |
| **`check_lint_report` pass** | No JVM / Android SDK; pre-existing. |

---

## 9. Reviewer declaration

- I modified **no** source file, test, guard, workflow or document as a lasting change.
- All negative tests were performed by mutating the working tree and restoring it; verification of restoration:
  `git status --porcelain` → **empty**; `git rev-parse --short HEAD` → **1ddda32**; `functions/src/index.ts`
  sha256 → `8a58377c474df5b9878d20b35328ba9a9f23020087aeb628285e558670b10cf3`; `ci.yml`, `package.json`,
  `firestore.indexes.json` and all three modified guards byte-identical to `origin/main`.
- I did not commit, push, merge, deploy, reset or force-push. I did not touch PR #177.
- **One residue of my own, disclosed:** my 4-depth nesting test left empty directories `functions/test/a/b/c`.
  They were untracked (git ignores empty directories), so `git status` did not show them and my first cleanup
  missed them. I found them on a final sweep and removed them. Final state: `functions/test/` contains only
  the 55 test files, `callables/` and `support/`, and `npm test` still reports **700 / 700**.
- One deviation from "do not modify": that removal deleted directories **I** had created, not repository
  content. No tracked file was touched.

---

## 10. Is PR #177 safe to merge?

**Yes — and it already is merged.** The delivered work is correct, scoped, verified, and CI-green on the exact
head and on `main`.

The three conditions in §1 are genuine hardening gaps, not defects in what shipped:

- **C1** is the one I would fix next. The guard verifies CI by substring, so a step disabled with `if: false`
  leaves all three guards green. Mitigated by `npm test` still executing the 19 callable tests — the lost
  protection is the pinned-count tripwire, not execution.
- **C2** is a bounded blind spot: a test in `test/support/` is neither executed nor reported.
- **C3** is a documentation arithmetic inconsistency with no effect on any conclusion (40.8 % either way).

None of these undoes the central result: the guard can no longer be silently defeated by a nested directory,
a duplicated file, an unknown suite or a deleted CI step — all four of which I confirmed were silently
passable before this PR.
