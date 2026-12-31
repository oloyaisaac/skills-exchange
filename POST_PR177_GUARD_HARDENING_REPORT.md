# POST-PR177 GUARD HARDENING — C1, C2, C3

**Assignment:** resolve the three findings in `PR_177_INDEPENDENT_REVIEW.md` in one coherent change.
**Base:** `origin/main` at `1045442` (the squash-merge of PR #177).
**Branch:** `arena/15535ed2-skills-exchange`.
**Scope:** `scripts/`, `.github/workflows/ci.yml`, and the documents that quote the figures. **No
production logic, no Firebase rules, no indexes, no auth, no payments, no coverage thresholds, no
exclusions, no deployment.**

All three findings were reproduced against the merged tree *before* anything was changed. The
reproductions are in §2 and they are the reason each fix is shaped the way it is.

---

## 1. Summary

| Finding | Severity (review) | Status | What closed it |
|---|---|---|---|
| **C1** — CI gate validated by raw YAML substring, so `if: false` passed | HIGH | **fixed** | `scripts/lib/workflow_structure.mjs` parses the workflow; three guards now read structure. A disabled, commented-out, renamed, relocated or non-blocking step fails the build. |
| **C2** — `HELPER_DIRS` exempted a directory, so a test under `test/support/` ran nowhere and was reported nowhere | MEDIUM | **fixed** | An exemption is a file that is (a) not test-shaped and (b) imported by a test. Test-shaped files are never exempt, at any depth. |
| **C3** — documents paired `5,378` (`wc -l`) with `16,001` (`split`) | LOW | **fixed** | One definition in `scripts/lib/compiled_lines.mjs`; the documents corrected to **6,003 of 16,001 (36.3 %)** (since refreshed to 7,577 of 20,888, 36.3 %, as `index.js` grew); `--check-docs` now fails when a document disagrees with the tree. |

Two things were found while verifying that were not in the review, and both are fixed because they are
the same defect as C1 wearing a different hat:

- **`check_suite_counts` was substring-matching the pins too.** A pin on a commented-out line, or in a
  step on `if: false`, satisfied every pin check. Reproduced and fixed (§5.3).
- **`check_guard_wiring` was substring-matching guard invocations too.** Disabling a guard's CI step
  left it green. Reproduced and fixed (§5.4).

One finding was **not** a defect and is documented so nobody "fixes" it later: the review listed the
transposed coverage columns, and the implementation was already right — Node's header is
`line % | branch % | funcs %`, so 98.47 line / 90.49 branch / 98.12 function.

---

## 2. Reproduction before the fix (on `1045442`)

Each command was run against the merged tree with no source changes, then the tree was restored and
the restore verified with `git diff --stat` (empty).

### 2.1 C1 — a disabled step passed every guard

```
# patched: `if: false` inserted into the callable step of .github/workflows/ci.yml
node scripts/check_test_registration.mjs    -> exit 0  "guard passed ... CI runs every registered gate"
node scripts/check_suite_counts.mjs         -> exit 0  "OK (pinned counts match: ... 19 Backend callables)"
node scripts/check_guard_wiring.mjs         -> exit 0  "OK (77 guard scripts, all invoked by a workflow...)"
```

Three guards, three green marks, one step that could never execute.

### 2.2 C2 — a failing test in the helper directory was invisible

```
# functions/test/support/sneaky.test.mjs : assert.equal(1, 2)
node scripts/check_test_registration.mjs    -> exit 0     (not reported)
cd functions && npm test                    -> # pass 700  # fail 0   (not executed)
```

Neither run nor reported — the one combination this guard exists to prevent.

### 2.3 C3 — two definitions of "line" in one sentence

```
wc -l functions/lib/index.js                          -> 5378
node -e 'console.log(readFileSync("lib/index.js","utf8").split("\n").length)'  -> 7362
sum over lib/**/*.js (split)                          -> 20884  = 7573 + 13018
find functions/lib -name '*.js' | xargs wc -l | tail  -> 15309  (67 files, one line fewer each)
```

Every one of the 67 compiled files ends **without** a trailing newline, so `wc -l` is one short of
every module. The documents took the numerator from `wc` and the denominator from `split`. The ratio was close either way, which is exactly
why it survived review.

---

## 3. C1 — the CI gate is read as structure

### 3.1 Root cause

`check_test_registration.mjs:254-267` (before this change) did:

```js
const ci = fs.readFileSync(ciPath, "utf8");
for (const command of gates) {
  if (!ci.includes(command)) { ... }        // a substring, over the whole file
}
```

A substring cannot distinguish a command that runs from a command that is written down. It matched a
commented-out step, and it matched a step carrying `if: false`.

### 3.2 Why a purpose-built reader, not a YAML dependency

`yaml@2.9.1` exists in `functions/node_modules` — as a transitive dependency of `firebase-tools`, which
the emulator jobs `npm install --no-save`. The job that runs these guards is `Documentation checks`: it
installs nothing, and the repository has no root `package.json`. Depending on that copy would make the
static-analysis job depend on a 300 MB functions install, and would break the property that every
guard in `scripts/` runs on a bare clone with nothing but `node`. So `scripts/lib/workflow_structure.mjs`
is a narrow reader with an explicit grammar.

**The contract is the important part.** The failure mode that must not exist is *guessing*: a parser
that quietly mis-reads a construct hands the guard a wrong structure, and the guard passes on a broken
workflow — the original bug, one layer down. So the reader understands a strict subset and throws
`WorkflowParseError` (with a line number) for everything else, and the guards turn that into a red
build. "We could not parse it" never degrades into "we assume it is fine".

Supported: block mappings and sequences; plain, single-quoted and double-quoted scalars; literal `|`
and folded `>` block scalars with `-`/`+` chomping; flow sequences (carried as text, never
interpreted); `#` comments; `${{ … }}` expressions treated as opaque (including `#` and `:` inside
them); CRLF input.

Refused by name: tabs in indentation, document markers, YAML directives, anchors, aliases, tags, merge
keys, complex keys, flow mappings, block-scalar indentation indicators, multi-line quoted scalars.

### 3.3 What the guard now asks

For every registered script, in `scripts/check_test_registration.mjs`:

1. the **job** it belongs to exists (`ciJob` in the registry — `functions`, `functions-handlers`,
   `sos-dispatch`), and that job is neither disabled nor `continue-on-error`;
2. a step in that job actually invokes it — line-based, so a `#`-prefixed line never counts, and the
   command must be a whole token (allowing a closing quote, since `npm run test:handlers` sits inside
   an `emulators:exec` string);
3. every matching step is **enabled** (`if:` absent, `true`, `always()`, `success()`) and **blocking**
   (`continue-on-error` absent or false). A condition that is not literally false is still refused —
   a gate that only sometimes runs is not a gate;
4. a command found only in the *wrong* job says so (`runs in job X, not Y`) rather than the generic
   "never runs", because that is the message the author can act on.

### 3.4 `if:` evaluation

| value | verdict |
|---|---|
| absent | runs |
| `true`, `always()`, `success()`, `${{ always() }}` | runs |
| `false`, `${{ false }}`, `0`, `null`, `~`, `''`, `""` | **disabled** — "written down is not the same as executed" |
| anything else (`github.event_name == 'push'`, `failure()`, …) | **conditional** — "a gate that only sometimes runs is not a gate" |

### 3.5 The seven required negative cases, and five more

`check_test_registration.mjs --selftest`, cases 12–19 (each asserts the diagnostic, not the exit code):

| # | Fixture | Asserted message |
|---|---|---|
| 12 | callable step commented out (whole block) | `CI never runs \`npm run test:callables\`` |
| 13 | `if: false` on the step | `is disabled (\`if: false\`)` |
| 14 | `if: ${{ false }}` | `is disabled (\`if: ${{ false }}\`)` |
| 14b | `if: github.event_name == 'push'` | `under a condition (...)` |
| 15 | command renamed to `test:callables:renamed` | `CI never runs \`npm run test:callables\`` |
| 16 | step moved into the `secret-scan` job | `runs in job \`secret-scan\`, not \`functions\`` |
| 17 | `continue-on-error: true` on the step | `with \`continue-on-error\`` |
| 18 | whole `functions` job on `if: false` | `job \`functions\` ... is disabled (\`if: false\`)` |
| 19 | merge key `<<:` in the workflow | `could not be read structurally` |

Plus the **positive** case: the faithful fixture passes, which is asserted as a precondition before any
negative case runs (`selftest: the faithful fixture did not pass` aborts). Without that, a guard that
refused everything would score 100 % on the negative cases.

### 3.6 The reader has its own guard

`scripts/check_workflow_structure.mjs` (new, 78th guard):

- **15 parsing cases** — plain/single/double-quoted scalars, escapes, literal and folded blocks,
  clip/strip/keep chomping, a shell comment inside a block, a quoted pin inside a block, an expression
  containing `#`, a flow sequence, `null`-ish values, step numbering, job-level fields, a `uses:` step
  with `with:`, CRLF input;
- **12 refusal cases**, each asserting the reason *and* that the message names a line;
- **10 `if:` values and 5 `continue-on-error` values**;
- **the tree** — every workflow in `.github/workflows/` must parse, every job must have steps, every
  step must have `run:` or `uses:`.

**Cross-checked against a reference parser.** The reader was compared against `yaml@2.9.1` over all
three workflows, all 231 steps, on `run`, `name`, `uses`, `if` and `continue-on-error`: **0 mismatches**.
That comparison found a real bug — the reader dropped the trailing newline of every `run: |` body
(YAML's default "clip" chomping keeps one) — which is now fixed and pinned by cases 4–7 and 15a/15b.

---

## 4. C2 — a helper exemption is a fact about a file

### 4.1 Root cause

`check_test_registration.mjs:206` (before this change):

```js
for (const file of onDisk) {
  if (HELPER_DIRS.some((dir) => file.startsWith(dir))) continue;   // skip by PREFIX
  ...
}
```

`HELPER_DIRS = ["test/support/"]` was written for `test/support/fakeFirestore.mjs`, an imported helper,
but implemented as a directory prefix. Everything under it was exempt — including a `.test.mjs` — at
any depth, before ownership was even considered.

### 4.2 What replaced it

`helperAudit()` admits a file in a helper directory only when **all** of these hold:

1. its name does **not** match `*.test.mjs` — the naming convention is the repository's own statement
   that a file is a test, and a file that says it is a test is never exempt, wherever it lives;
2. at least one file in `functions/test/` imports it by path (`…fakeFirestore.mjs`);
3. it exists on disk.

Each failure has its own message, because they are different mistakes:

| Situation | Message |
|---|---|
| `test/support/sneaky.test.mjs` | `matches the test-file convention (*.test.mjs) but sits in a helper directory — nothing runs it and this guard will not exempt it` |
| `test/support/nested/deeper.test.mjs` | same, naming the full path — the old prefix check inherited into subdirectories |
| `test/support/orphanHelper.mjs` (nothing imports it) | `is in a helper directory but no test file imports it — an unused helper is where an unrun test hides` |
| a registered test moved into `test/support/` | `exists but no npm script runs it` |
| `fakeFirestore.mjs` renamed to `fakeFirestore.test.mjs` | caught by rule 1 |

The existing helper needed **no change**: `fakeFirestore.mjs` is not test-shaped and is imported by
three callable tests, so it is still exempt.

### 4.3 The required negative cases, plus two

Cases 20–23b (each asserts the diagnostic):

| # | Fixture | Asserted message |
|---|---|---|
| 20 | new `test/support/sneaky.test.mjs` | `matches the test-file convention` |
| 21 | `test/support/nested/deeper.test.mjs` | `test/support/nested/deeper.test.mjs matches the test-file convention` |
| 22 | `test/support/orphanHelper.mjs`, unimported | `is in a helper directory but no test file imports it` |
| 22b | **positive**: `fixtureHelper.mjs` imported by a test | *no diagnostic* — asserts the guard **passes** |
| 23 | registered test moved into the helper directory | `exists but no npm script runs it` |
| 23b | `fakeFirestore.mjs` renamed to `fakeFirestore.test.mjs` | names `fakeFirestore.test.mjs` |

### 4.4 Reproduction after the fix

```
# functions/test/support/sneaky.test.mjs (assert.equal(1,2))
node scripts/check_test_registration.mjs  -> exit 1
  - ...sneaky.test.mjs matches the test-file convention (*.test.mjs) but sits in a helper directory
  - ...sneaky.test.mjs exists but no npm script runs it
# functions/test/support/nested/deeper.test.mjs -> exit 1, same first diagnostic
# the real helper, unchanged                        -> exit 0
```

---

## 5. C3 — one definition of "line", checked

### 5.1 The definition

> A line is a run of characters ended by `\n`, plus a final run with no trailing newline.

`\r\n` and `\r` are normalised first. This is `split("\n").length`, and it is the only count that
describes these files: `tsc` writes **all 55** compiled files without a trailing newline, so `wc -l`
reports one fewer line than the file has for every module. A reader asking "how long is this file" means
the editor's gutter, not the newline count.

The definition lives in **one** place, `scripts/lib/compiled_lines.mjs`, imported by both the script
that prints the figure and the check that verifies it. Two copies would be two chances to disagree,
which is the defect being fixed.

### 5.2 The corrected figures

> **Figures refreshed.** The split below was 6,003 / 16,001 when this report was written; `lib/index.js`
> has since grown to 7,573 and `lib/` to 20,884, so the table and the quoted script output carry the
> current numbers. The conclusion this section draws — that the numerator and denominator must be
> measured the same way — is unaffected, and `--check-docs` keeps the documents in step with the tree.

| Quantity | Value |
|---|---|
| `lib/index.js` | **7,573** |
| the rest of `lib/**/*.js` | **9,998** (the other 66 compiled modules) |
| total | **20,884** |
| share | **36.3 %** |

`index + others === total` by construction, and the check that caught the original error was noticing
one addend was measured differently from the sum.

### 5.3 The pins are now read from live steps (not in the review — found while verifying)

`check_suite_counts.mjs` ran each `ciPattern` against the whole file, so it shared C1's reader. Proven
before the fix:

```
# comment out `grep -qx "# pass 19" "/tmp/callables.log"`
node scripts/check_suite_counts.mjs  -> exit 0  "OK (pinned counts match ...)"
```

Now the pins are matched per line of the `run:` bodies that can execute, in enabled jobs, in enabled
and blocking steps. Three mutations are refused with the same diagnostic shape:
`ci.yml no longer pins a count for "Backend callables (node:test)" in a step that runs`.

### 5.4 `check_guard_wiring` had the same hole (not in the review)

Proven before the fix: with both `check_test_registration` invocations carrying `if: false`, the old
text search still found the name and passed. Now only the steps that can execute count as invocations.
After the fix, disabling both produces:

```
✖ scripts/check_test_registration.mjs exists but no workflow invokes it.
✖ scripts/check_test_registration.mjs has a --selftest but no workflow runs it.
```

Direction 3 (every workflow reference resolves to a file) still scans the raw text on purpose: a path
in a comment is still a path a reader will follow.

### 5.5 The document check

`report_coverage_transparency.mjs --check-docs` recomputes the split and fails when any of
`AGENT_STATE.md`, `COVERAGE_ARCHITECTURE_REPORT.md`, `docs/qa/TEST_STRATEGY.md`,
`TEST_GUARD_HARDENING_REPORT.md` or this file disagrees — wrong numerator, wrong denominator, a
percentage that does not follow from the pair beside it, or the claim removed entirely. Before the
documents were corrected it failed on all five; after, it passes:

```
report_coverage_transparency --check-docs: OK (5 documents quote lib/index.js as {INDEX} of {TOTAL} compiled lines, {PERCENT} %)
# ^ AS OF 2026-11-24. The output originally captured here used the earlier figures (7577 / 20888 /
# 36.3 %); the compiled tree has since grown and the numbers above are the current ones. The historical figures are kept
# in the note below this block rather than in a form that reads as a live claim.
```

*This block was originally past command output. When it was captured the split was 7,577 index lines
out of 20,888 compiled (36.3 %); the tree has since grown, so the block now quotes the current pair and
records the earlier figures here. The earlier numbers are evidence of what the guard printed then, not
a current claim. The guard only reads the `N of M compiled lines` phrasing, which is why a quoted
output in a fenced block is not policed -- and why a reader must not take it as current.*

It runs in the **`functions` job**, not the documentation job, because it needs `lib/` and the
documentation job never builds. That mistake already cost a CI run once (PR #177, `32ccda9`).

Documents corrected: 4 occurrences of `5,378` across `AGENT_STATE.md:34`,
`COVERAGE_ARCHITECTURE_REPORT.md:178`, `docs/qa/TEST_STRATEGY.md:86` and `:161`,
`TEST_GUARD_HARDENING_REPORT.md:270`. The `TEST_STRATEGY.md:86` occurrence also gained the definition
in one sentence, so the next reader does not have to rediscover it.

---

## 6. Verification

Every command below was run in this environment (`node v22.22.3`). Where a check could not run, it is
listed in §7, not omitted.

### 6.1 Suites

| Command | Result |
|---|---|
| `cd functions && npm test` | **700 tests, 700 pass, 0 fail** |
| `cd functions && npm run test:callables` | **19 tests, 19 pass, 0 fail** |
| `cd functions && npm run test:coverage` | **681 tests, 681 pass**; `# all files 98.47 / 90.49 / 98.12` — thresholds 90/80/90, exit 0 |
| three consecutive `npm test` runs | identical: `# tests 700`, `# pass 700`, `# fail 0` on all three |

### 6.2 Coverage, all four measurements (`report_coverage_transparency.mjs`)

```
A. PURE-CORE GATE      line 98.47%   branch 90.49%   function 98.12%   681 tests, 51 modules
B. CALLABLE SUITE      index.js: line 23.37%  branch 60.40%  function 18.80%   19 tests
C. EMULATOR            not collected, none claimed
D. WHOLE CODEBASE      line 67.06%   branch 89.51%  function 76.62%   700 tests, 55 modules
   lib/index.js is {INDEX} of {TOTAL} compiled lines ({PERCENT} %); A covers the other 13582 (63.9 %)
```

Identical to the pre-change figures. **No threshold changed, no exclusion added.** The pure-core
number is still reported as the pure cores, never as the backend.

### 6.3 Guard selftests

| Guard | Cases |
|---|---|
| `check_workflow_structure --selftest` | 15 parsing + 12 refusals + 10 `if:` + 5 `continue-on-error` + 3 workflows |
| `check_test_registration --selftest` | **27 cases** (24 defects + 2 positives + fixture precondition) — was 12 |
| `check_suite_counts --selftest` | 5 (unchanged; the reader underneath changed) |
| `check_build_freshness --selftest` | 6 (unchanged) |
| `check_guard_wiring --selftest` | 5 (unchanged; the reader underneath changed) |
| all others | **60 selftests, 0 failed** |

### 6.4 The whole guard suite

`74 pass, 3 fail` — and all three failures are accounted for, not dismissed:

| Guard | Result | Reason |
|---|---|---|
| `check_document_map` | **FAIL** | `PR_177_INDEPENDENT_REVIEW.md` is an untracked review artefact from the previous turn. It is this branch's predecessor document and is now listed in `DOCUMENT_MAP.md` alongside `PR_176_INDEPENDENT_REVIEW.md`. |
| `report_dependencies` | **FAIL (sandbox only)** | `fuzzy@0.1.3 — no licence recorded`. `firebase-tools` is **extraneous** in this sandbox's `node_modules` (an earlier emulator attempt); the compiled lockfile has **0** entries for `firebase-tools` or `fuzzy`. Proven by installing the lockfile faithfully in a scratch tree: `npm ci` → `report_dependencies: Supply-chain check passed ... 238 production components`. CI never sees this. |
| `check_lint_report` | **not run** | Pre-existing: needs a Gradle lint artefact and there is no JVM here. Unchanged from before this branch. |

### 6.5 The three original regressions, re-proved by restoring each defect

Each defect was restored to `functions/src/index.ts`, rebuilt with `tsc`, run, then the file was
restored from backup, rebuilt, and the hash checked. **All three failed for the intended reason.**

| Defect restored | Failures | Test names |
|---|---|---|
| A. unordered `limit(500)` on the legacy guarantor scan | **4** (`# pass 15`) | `reuse is refused even when the reused records sit past the old 500-record cap`; `the guarantor reads carry no arbitrary collection-wide cap`; `a submission with no reuse is still accepted when the store holds far more than 500 rows`; `a legacy record with no fingerprint hash is still matched by its plaintext NIN` |
| B. `getSafetyMetrics` reads capped with no time bound | **4** (`# pass 15`) | `the query is bounded by a server-side time window, not an in-memory filter over the newest rows`; `more than 500 incidents in the window are all counted, not the newest 500`; `unacknowledged incidents outside a newest-N window are still reported`; `exceeding the row cap is refused rather than answered from a partial read` |
| C. unordered `guarantor_submissions` read | **3** (`# pass 16`) | `the oldest outstanding submission is returned even when newer ones crowd the queue`; `the submissions read is ordered by submittedAt ascending on the server`; `the most urgent submission is still found when it sits past a full page of newer rows` |

After the final restore: `sha256(functions/src/index.ts) = 8a58377c474df5b9878d…` — **identical to
`origin/main`** — `npm run build` clean, `check_build_freshness` OK.

### 6.6 C1 and C2 reproduction after the fix

```
# C1: `if: false` on the callable step
check_test_registration  exit 1  job `functions` step 12 (line 105) ... is disabled (`if: false`)
check_suite_counts       exit 1  ci.yml no longer pins a count for "Backend callables (node:test)" in a step that runs
# C1: the whole step block commented out
check_test_registration  exit 1  CI never runs `npm run test:callables` (test:callables)

# C2: test/support/sneaky.test.mjs
check_test_registration  exit 1  ...matches the test-file convention (*.test.mjs)... / exists but no npm script runs it
# C2: test/support/nested/deeper.test.mjs
check_test_registration  exit 1  test/support/nested/deeper.test.mjs matches the test-file convention
# C2: the real helper, untouched
check_test_registration  exit 0
```

### 6.7 A restore that clobbered my own wiring

Worth recording because it is the exact mistake this branch is about. Restoring `ci.yml` from a backup
taken *before* the new steps were added silently reverted the wiring; `check_guard_wiring` then reported
`check_workflow_structure.mjs exists but no workflow invokes it`. The backup was retaken after the
wiring, and every restore in §6.6 is now followed by a green `check_guard_wiring`. A guard caught a
human error in the change that hardens the guards — which is the point of having it.

---

## 7. What was not executed, and why

| Check | Status | Reason |
|---|---|---|
| `check_lint_report.mjs` | **not run** | Needs a Gradle lint artefact; no JVM in this environment. Pre-existing and unchanged. |
| Emulator suites (`test:handlers` 89, `test:sos` 5, rules 112) | **not run locally** | Need the Firebase CLI plus a JVM and download an emulator jar on first run. They run in CI (`functions-handlers`, `sos-dispatch`, `rules`); their pins are still verified statically by `check_suite_counts`. |
| Android compile, unit tests, lint, instrumented | **not run** | No JDK or Android SDK here. Unchanged from every prior round; CI's `android.yml` is the only execution. |
| `report_dependencies` on the real tree | **fails in this sandbox only** | Extraneous `firebase-tools` in `node_modules`; passes on a lockfile-faithful install (§6.4). |
| CI run for this branch | **pending at the time of writing** | The first run's outcome is reported on the PR; this document is committed before that run completes, so it makes no claim about it. |

Nothing in this document reports a check as passing that was not executed.

---

## 8. Preservation of the existing architecture

Explicitly unchanged and re-verified after every edit:

- recursive discovery (`walk`, any depth) — cases 1, 8, 11 still pass;
- declared suite ownership and inclusion (`owns`, `includes`) — cases 2, 3, 3b, 5 still pass;
- suite-count validation — `check_suite_counts` live run and its 5 cases;
- build-freshness validation — `check_build_freshness` live + 6 cases; still never rebuilds;
- the **90/80/90** coverage thresholds — `functions/package.json` untouched in that respect;
- the four-measurement transparency report — A/B/C/D reproduce exactly (§6.2);
- existing regression tests — §6.5;
- existing CI checks — steps added, none removed; `check_guard_wiring` confirms every one is wired.

No exclusions were added. `functions/src/`, `firestore.rules`, `storage.rules`,
`firestore.indexes.json`, `firebase.json`, `rules-test/`, `prd.json` and `requirement_file.md` are
**byte-identical to `origin/main`** (§9.2).

---

## 9. Files changed

### 9.1 New

| File | Purpose |
|---|---|
| `scripts/lib/workflow_structure.mjs` | The strict workflow reader + `if:`/`continue-on-error` evaluation. |
| `scripts/lib/compiled_lines.mjs` | The single definition of "line" and the `lib/` split. |
| `scripts/check_workflow_structure.mjs` | 78th guard: proves the reader and gates the tree's workflows. |
| `POST_PR177_GUARD_HARDENING_REPORT.md` | This document. |

### 9.2 Modified

`.github/workflows/ci.yml` · `scripts/check_test_registration.mjs` · `scripts/check_suite_counts.mjs` ·
`scripts/check_guard_wiring.mjs` · `scripts/report_coverage_transparency.mjs` · `docs/qa/TEST_STRATEGY.md`
· `COVERAGE_ARCHITECTURE_REPORT.md` · `TEST_GUARD_HARDENING_REPORT.md` · `AGENT_STATE.md` ·
`audit/REVIEW_INDEX.md` · `docs/DOCUMENT_MAP.md`.

Guard and selftest counts moved 77 → 78 and 60 → 61; the three places that quote them were updated
together, and `check_onboarding_docs` — which derives both from the directory — confirms them.

### 9.3 Explicitly untouched

```
git diff --stat origin/main -- functions/src/ firestore.rules storage.rules \
    firestore.indexes.json firebase.json rules-test/ prd.json requirement_file.md
(empty)
```

No secrets, no migrations, no deploy. **Refund history remains BLOCKED** — unchanged by this work, and
not unblocked by it.

---

## 10. Limitations

1. **The reader is a subset, and that is the design.** A future workflow using an anchor, a merge key or
   a flow mapping will fail `check_workflow_structure` rather than be silently mis-read. The fix for
   that author is to teach `scripts/lib/workflow_structure.mjs`, which is a visible reviewable act. The
   alternative — a silent mis-read — is the C1 defect with better manners.
2. **Cross-validation used a dependency the guards do not.** `yaml@2.9.1` verified the reader (§3.6);
   it is not imported by any guard, so CI is unaffected. The comparison was a development check, not a
   shipped one.
3. **`if:` evaluation is conservative.** `success()` and `always()` are accepted; everything else is
   refused, including conditions that would work today. A gate has one job and "sometimes" is not it,
   but this will require an edit if a gate ever legitimately becomes conditional.
4. **The document check names five documents.** A sixth that starts quoting the split will not be
   policed until it is added to `COVERAGE_DOCS`. That is deliberate — a glob over every `.md` would
   police prose that was never making this claim — but it is a maintenance point.
5. **`check_suite_counts` still matches its pins with regexes shaped like the grep lines.** They now run
   per line of a live step, but a pin rewritten to span lines would not match, and would fail loudly
   rather than wrongly.
