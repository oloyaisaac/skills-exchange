# Test Guard Hardening and Coverage Transparency — R16

**Branch:** `arena/15535ed2-skills-exchange`
**Base:** `origin/main` @ `fc7f42d` (PR #176, squash-merged)
**Date:** 2026-12-03
**Status:** complete locally; CI verification recorded in §9

---

## 1. Original guard defects

The independent review of PR #176 found that the coverage *architecture* was sound but the *guard
policing it* could not see its own subject. Three defects, plus two later found while building the
negative tests:

| # | Defect | Consequence |
|---|---|---|
| 1 | `check_test_registration.mjs` enumerated `functions/test/` **non-recursively** (`readdirSync`, flat) | The three files in `test/callables/` — the ones the guard exists to police — were absent from `onDisk`. Verified at runtime: 57 entries, `includes callables? false`. |
| 2 | Its CI gate list was hardcoded `["npm test", "test:coverage", "test:handlers", "test:sos"]` and never gained `test:callables` | Deleting the callable step from `ci.yml` left the guard **green**, while its success message claimed *"CI runs every gate."* |
| 3 | `check_suite_counts.mjs` had **no `--selftest` at all** | Its correctness had only ever been observed on a tree that happened to be correct. |
| 4 | No test script ran before a build | Tests import `lib/*.js`, which is untracked generated output. A `src/` edit without `tsc` silently tests the previous compile. |
| 5 | Coverage was documented qualitatively, never quantified | `98.47 %` was presented beside a `90 %` floor with no mention that 41 % of compiled lines sit outside it. |
| 6 | The live freshness check was first wired into the *documentation* job (my error, caught by CI) | That job has no `lib/`, so the guard failed — correctly. Moved to the build job. See §9.1. |

**Root cause, in one sentence:** each guard encoded a *snapshot* of the layout it was written for,
rather than the *invariant* it was meant to protect. A flat directory scan and a hardcoded gate list
are both descriptions of today's tree; the moment the tree grew a subdirectory or a suite, the
description stopped matching and the guard kept reporting success.

---

## 2. Architecture changes

### 2.1 `check_test_registration.mjs` — rewritten around declared ownership

The critical correction is conceptual. `npm test` is an **umbrella**: it runs `test/*.test.mjs` **and**
`test/callables/*.test.mjs` (58 files, 700 tests). `test:callables` re-runs those same 3 files as a
focused, count-pinned gate (19 tests). So "every file is run by exactly one script" — the old rule —
was **factually wrong about the real architecture**. Attempting to enforce it produces either a false
failure on the umbrella or, as happened, a blind spot.

Ownership is now **declared, never inferred**:

```js
const RUNNERS = [
  { script: "test", owns: ["test/*.test.mjs"], includes: ["test:callables"] },
  { script: "test:callables", owns: ["test/callables/*.test.mjs"] },
  { script: "test:handlers", owns: ["test/handlers.emulator.mjs"] },
  { script: "test:sos", owns: ["test/sosDispatchTrigger.emulator.mjs"], optional: true },
];
const MEASURERS = [{ script: "test:coverage", measures: "test" }];
const HELPER_DIRS = ["test/support/"];
```

Nine rules, all derived from that registry:

1. **Recursive discovery.** `walk()` uses `readdirSync(…, { withFileTypes: true })` and recurses, so a
   file at any depth is seen. This is the direct fix for defect 1.
2. **Ownership.** Every non-helper `.mjs` under `functions/test/` has at least one registered owner.
3. **Declaration drift.** Every file a suite actually runs must fall inside its declared `owns` scope
   (plus `includes`). A glob that quietly grows beyond what the guard reviewed is refused.
4. **Duplication.** Two files sharing a basename in different suite directories fail — this is exactly
   how a `git mv` plus a merge reintroduced 19 tests during PR #176.
5. **Stale globs.** A runner whose glob matches nothing fails.
6. **Phantom files.** A runner naming a non-existent file fails.
7. **Unknown suites.** Any `test*` script that runs test files but is absent from the registry is
   refused — adding a suite is now a deliberate, reviewed act rather than a silent bypass.
8. **Missing test directory.** Absent `functions/test/` is reported explicitly instead of yielding an
   empty, vacuously-passing scan.
9. **Coverage scope.** `test:coverage` measures exactly the pure-core set, and no file that runs is
   left unmeasured unless declared a callable suite. When a registered script is *removed*, its files
   become unreachable and rule 2 catches them.

### 2.2 CI gate registration (defect 2)

The gate list is now **derived** from `RUNNERS`, so a newly registered runner cannot be forgotten:

```js
const gates = RUNNERS.filter((e) => typeof scripts[e.script] === "string")
  .map((e) => (e.script === "test" ? "npm test" : `npm run ${e.script}`));
```

Renaming a script is also covered: `test:callable` (singular) is not in the registry, so the
`test:callables` script is reported missing **and** the rename surfaces as an unknown suite.

### 2.3 `check_suite_counts.mjs` — first negative test (defect 3)

Refactored from a top-level script into `check(treeRoot) → problems[]` so it can run against a
fixture, with a five-case `--selftest`:

| Case | Deliberate defect | Expected refusal |
|---|---|---|
| 1 | CI pin 19 → 18 | `ci.yml pins 18` |
| 2 | CI pin line deleted | `no longer pins a count` |
| 3 | suite source file deleted | `is missing` |
| 4 | duplicated test declaration | `ci.yml pins 19` (count moves to 20) |
| 5 | stale documented count 681 → 999 | `is quoted as 999` |

Case 4 is the duplication tripwire working from the *other* direction to the registration guard: the
count pin catches a duplicate even if the file were placed somewhere no ownership rule reaches.

### 2.4 Coverage transparency (defect 5)

New `scripts/report_coverage_transparency.mjs` measures all four figures from the current tree in one
run — no thresholds, no exclusions, nothing edited to make a number look better. It is wired into CI
so the four numbers appear together in every build log.

### 2.5 Build freshness (defect 4)

New `scripts/check_build_freshness.mjs`, invoked by every suite that consumes compiled output:

```json
"test:fresh":     "node ../scripts/check_build_freshness.mjs",
"test":           "npm run test:fresh && node --test test/*.test.mjs test/callables/*.test.mjs",
"test:coverage":  "npm run test:fresh && node --test --experimental-test-coverage …",
"test:callables": "npm run test:fresh && node --test test/callables/*.test.mjs",
"test:handlers":  "npm run test:fresh && node --test test/handlers.emulator.mjs",
"test:sos":       "npm run test:fresh && node --test test/sosDispatchTrigger.emulator.mjs"
```

It compares mtimes for every `src/**/*.ts` → `lib/**/*.js` pair, refuses missing or orphaned output,
and refuses a missing `src/` or `lib/`. A one-second tolerance absorbs filesystem granularity without
hiding real staleness. It deliberately does **not** rebuild: the correct action is always the same,
and a guard that rebuilds would mask a broken build.

An escape hatch exists for single-file iteration, and it is loud:

```
SKILLS_EXCHANGE_SKIP_BUILD_FRESHNESS=1
  → "check_build_freshness: SKIPPED … tests may run against stale compiled code"
```

---

## 3. Exact files changed

| File | Change |
|---|---|
| `scripts/check_test_registration.mjs` | rewritten: recursive walk, explicit ownership registry, declaration-drift, duplication, missing-directory and unknown-suite rules; derived CI gate list; 12-case selftest |
| `scripts/check_suite_counts.mjs` | refactored to `check(tree) → problems[]`; added first-ever `--selftest` with 5 cases |
| `scripts/check_build_freshness.mjs` | **new** — stale-artifact guard, 6-case selftest |
| `scripts/report_coverage_transparency.mjs` | **new** — measures A/B/C/D together |
| `functions/package.json` | `test:fresh` added; all five test scripts prefixed with it |
| `.github/workflows/ci.yml` | suite-counts + build-freshness selftests; freshness check; transparency report step |
| `docs/qa/TEST_STRATEGY.md` | §3 rewritten with the four measurements; stale figures corrected; guard/self-test counts 77/60 |
| `COVERAGE_ARCHITECTURE_REPORT.md` | §11.2 quantified (was qualitative) |
| `audit/REVIEW_INDEX.md` | quoted guard count 75 → 77 |
| `docs/DOCUMENT_MAP.md` | this report and the PR #176 review indexed |
| `TEST_GUARD_HARDENING_REPORT.md` | **new** (this file) |

**No production file changed.** `functions/src/` diff against `origin/main` is empty; `index.ts` sha256
`8a58377c…` before and after every experiment.

---

## 4. Negative-test evidence

Every guard was attacked with a real tree mutation, not a mock.

### 4.1 `check_test_registration --selftest` — 12 cases, all refused for the intended reason

```
Test-registration guard selftest passed: the faithful fixture passes, and 12 deliberate defects are
each refused for their intended reason (unregistered nested test, out-of-scope assignment, missing
script, orphaned suite files, missing CI step, renamed script, unknown suite, duplicate file, missing
test directory, stale glob, coverage under-measuring, coverage over-measuring).
```

Each case asserts the **reason**, not merely that the guard exited non-zero — an earlier draft passed
12/12 while three of them were failing for the wrong reason, which the harness caught.

### 4.2 The two original review findings, proved fixed against the real tree

**Finding 1 — unregistered nested test.** Previously passed silently.

```
$ mkdir -p functions/test/deep && echo '…' > functions/test/deep/x.test.mjs
$ node scripts/check_test_registration.mjs
Test-registration guard FAILED:
  - test/deep/x.test.mjs exists but no npm script runs it — add it to a registered suite's glob,
    never leave it unreachable
```

**Finding 2 — callable suite removed from `npm test` and from CI.** Previously passed silently.

```
$ <remove callables from npm test script and delete the CI step>
$ node scripts/check_test_registration.mjs
Test-registration guard FAILED:
  - CI never runs `npm run test:callables` — a gate the pipeline does not run is a suggestion, not a gate
```

### 4.3 `check_build_freshness --selftest` — 6 cases

```
check_build_freshness --selftest: OK (fresh build passes; stale lib, missing output, orphaned output,
missing lib dir and missing src dir are each refused for its intended reason)
```

### 4.4 `check_suite_counts --selftest` — 5 cases

```
check_suite_counts --selftest: OK (faithful fixture passes; a wrong pin, a deleted pin, a missing
source, a duplicated test and a stale documented count are each refused for its intended reason)
```

### 4.5 Real-tree proof of the stale-artifact trap

```
$ printf '\n// stale\n' >> functions/src/index.ts     # edit source, do not rebuild
$ npm test
  - lib/index.js is older than src/index.ts — the compiled artifact predates the source …
  exit=1                                    # 0 test lines printed
$ npm run build && npm test
  # pass 700                                # exit=0
```

---

## 5. Full test results (all executed locally)

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | clean |
| `npm test` | 0 | **700 tests, 700 pass, 0 fail, 0 skipped, 0 cancelled, 0 todo** |
| `npm test` ×3 | 0 | 700 / 700 / 700 — deterministic |
| `npm run test:coverage` | 0 | **98.47 / 90.49 / 98.12**, 681 tests |
| `npm run test:callables` | 0 | **19 / 19** |
| `npm run test:fresh` | 0 | freshness OK |
| all `scripts/check_*.mjs` | — | all green except `check_lint_report` (no JVM — pre-existing) |
| all selftests | 0 | **60 run, 0 failed** |

**Every test runs exactly once.** 681 (pure-core) + 19 (callables) = 700, with the 19 also executed
inside the umbrella by design and pinned separately. A duplication would break the 700 pin (proved:
`706 ≠ 700`, `687 ≠ 681`).

**Regression protection intact** — defect A restored and rebuilt:

```
$ node --test test/callables/guarantorReuseCompleteness.test.mjs
  # tests 6   # pass 1   # fail 5
```

Source restored to sha256 `8a58377c474df5b9878d20b35328ba9a9f23020087aeb628285e558670b10cf3`.

**Refund history remains BLOCKED** — `REGRESSION_HARDENING_REPORT.md:30`,
`src/index.ts:3955 const REFUNDS_ENABLED = false;`, unchanged and still not marked complete.

**Thresholds unchanged:** `--test-coverage-lines=90 --test-coverage-branches=80
--test-coverage-functions=90`, byte-identical to before. No `--test-coverage-exclude`.

---

## 6. Coverage measurements and methodology

Reproduced from the current tree; regenerate with `node scripts/report_coverage_transparency.mjs`.

| | Measurement | Tests | Line | Branch | Function | Enforced |
|---|---|---|---|---|---|---|
| **A** | Pure-core gate — `test/*.test.mjs` over `lib/**/*.js` | 681 | **98.47 %** | **90.49 %** | 98.12 % | **yes, 90/80/90** |
| **B** | `lib/index.js` when only the callables suite loads it | 19 | **23.37 %** | 60.40 % | 18.80 % | count-pinned only |
| **C** | Emulator integration — `test/*.emulator.mjs` | 89 + 5 | not collected | — | — | count-pinned |
| **D** | Whole codebase — all suites over `lib/**/*.js` | 700 | **67.06 %** | 89.51 % | 76.62 % | **no floor** |

**Column order note.** The column headers printed by Node are `line % | branch % | funcs %`. The
assignment brief labelled the figures "98.47% line, 90.49% function, 98.12% branch" — that is
**transposed**. The correct reading is **98.47 line / 90.49 branch / 98.12 function**, confirmed
against the report header at `# file | line % | branch % | funcs %`.

**Scope of the gate.** `lib/index.js` is {INDEX} of {TOTAL} compiled lines ({PERCENT} %), and A measures
none of it. Solving for Node's *instrumented* line counts (which exclude blanks and comments) from
A, B and D gives a split of **58.18 % in A / 41.82 % out** — the physical-line ratio is a close proxy.
This is why D is 31 points below A.

**Methodology.** Each row is a separate `node --test --experimental-test-coverage
--test-coverage-include=…` invocation over an explicit file set. No row shares a process with another,
so no row's denominator can be inflated by a module another suite happened to load. C collects no
coverage and no coverage is claimed for it.

**The 67.06 % figure reproduced exactly** from the independent review. No exclusions were introduced
and nothing was tuned.

---

## 7. Build safeguards

| Question | Answer |
|---|---|
| Which commands require a build? | All five: `test`, `test:coverage`, `test:callables`, `test:handlers`, `test:sos` — every one imports `lib/*.js`. |
| Does the documented full-test command use fresh output? | Yes: each is prefixed `npm run test:fresh &&`. |
| Can stale output be used accidentally? | No — the guard exits 1 before any test runs (proved: exit 1 stale, exit 0 fresh). |
| Are repeated builds avoided? | Yes. The guard compares mtimes and never invokes `tsc`, so it costs milliseconds and triggers no rebuild. |
| Is a build-before-test guard proven? | Yes — `check_build_freshness --selftest`, 6 cases. |
| Are generated artifacts committed? | No. `git ls-tree origin/main -- functions/lib` is empty; `lib/` remains untracked. |

CI was already safe (`ci.yml` runs `npm run build` before `npm test`); this protects the local path,
which is where the reviewer actually hit the trap.

---

## 8. Remaining limitations

1. **`check_lint_report` cannot pass here** — no JVM/Android SDK. Pre-existing, unrelated to this work.
2. **Emulator suites cannot run locally** — no JVM for the Firestore emulator. Their correctness is
   verified by CI step outcomes, not locally; the workflow and pins were inspected, not executed.
3. **CI log bodies are unreadable from this sandbox** (`gh run view --log` returns 258 bytes), so CI's
   printed percentages are not independently quoted. Step-level outcomes are.
4. **`test/support/fakeFirestore.mjs` is matched by no script** — benign (it declares 0 tests) and now
   explicitly exempted via `HELPER_DIRS` rather than accidentally invisible.
5. **Refund history remains BLOCKED** — `REFUNDS_ENABLED = false` makes `applyRefundEffect`
   unreachable. Unchanged; not marked complete.

---

## 9. CI evidence

**CI is green on the pushed commit** — all 11 checks pass, `mergeStateStatus` `CLEAN`.

| Workflow | Run | Result |
|---|---|---|
| CI | `47157470149` @ `91a393b` | **success** (8/8 jobs) |
| Android build | `47157470160` @ `91a393b` | **success** (both jobs) |

The new steps all executed and passed:

```
Documentation checks
  success  node scripts/check_suite_counts.mjs --selftest
  success  node scripts/check_build_freshness.mjs --selftest
  success  node scripts/check_suite_counts.mjs
Backend build and tests
  success  node ../scripts/check_build_freshness.mjs
  success  npm test
  success  npm run test:coverage
  success  Coverage transparency (pure-core vs callable vs whole codebase)
```

### 9.1 CI caught a real wiring error in this PR

The first CI run (`47157045954` @ `32ccda9`) **failed**, on `Run node scripts/check_build_freshness.mjs`
in the *Documentation checks* job. The guard was right: that job never runs `npm ci` or
`npm run build`, so `functions/lib` does not exist there and it correctly reported a missing compiled
directory.

That is the guard proving itself before it ever reached a reviewer — and it was a genuine wiring
mistake of mine, not a guard defect. Fixed in `91a393b`: the live check now runs in *Backend build and
tests* immediately after `npm run build` (the job that compiles), while `--selftest` stays in the
documentation job where it needs no build.

**Not observed:** CI's own printed percentages. `gh run view --log` is blocked by sandbox egress
(258 bytes returned), so the step outcomes above are GitHub's and the percentages in §6 are local.

---

## 10. Branch and PR

- **Branch:** `arena/15535ed2-skills-exchange`, merged up to `origin/main` (`fc7f42d`) so the PR is
  based on latest main without a force-push.
- **PR:** see the link reported with this assignment.
- **Not merged, not deployed.** Deploy remains a no-op without `FIREBASE_SERVICE_ACCOUNT`.
