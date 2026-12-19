# PR #178 — INDEPENDENT FINAL ADVERSARIAL CI INTEGRITY AND WORKFLOW SECURITY REVIEW

**Reviewer role:** independent reviewer (not the implementation agent)
**Repository:** `oloyaisaac/skills-exchange`
**PR:** #178 — `test(guards): read workflow structure not text; close helper blind spot; one line definition (R16-4)`
**Reviewed head:** `7090dbbb6c7df2bcd657f563c236c1dbb6c723bb`
**Merge commit:** `c176faefeafdd81bbc8497d989de806916001245` (squash-merged into `main` 2026-12-03T18:40:25Z)
**Base of record:** `1045442`
**Date of review:** 2026-11-24 (session clock) — reviewed against the tree as merged

> **Status change that frames this entire review.** When this assignment was issued the PR was
> expected to be open. It is not: **PR #178 is MERGED**, and `main` (`c176fae`) is **content-identical**
> to the reviewed head. I verified this rather than assuming it:
>
> ```
> git diff --stat 7090dbb c176fae   →   (empty; identical trees)
> gh pr view 178 → state=MERGED mergedAt=2026-12-03T18:40:25Z mergeCommit=c176faef
> ```
>
> So this is not a pre-merge gate. Everything below is a finding about **code already running on
> production `main`**, and the correction plan in §16 is remediation, not a review gate.

---

## 1. Repository and branch state

| Item | Value |
|---|---|
| Branch reviewed | `arena/15535ed2-skills-exchange` |
| Local HEAD | `7090dbb` — equals PR head |
| `origin/main` | `c176fae` (advanced past base `1045442` by the squash merge) |
| Working tree | clean (`git status --porcelain` empty) |
| Is `7090dbb` an ancestor of `main`? | **No** — squash-merged, so history was rewritten into one commit |
| Content equality | **Yes** — `git diff 7090dbb c176fae` is empty |
| Protected files | `prd.json`, `requirement_file.md` **blob-identical** to pre-PR (`e9e32993…`, `2296066a…`) |
| New commits during review | none |

**Consequence of the squash merge:** because the implementation history was collapsed, the per-commit
reasoning in `CI_INTEGRITY_HARDENING_REPORT.md` (§4, §7.1) can no longer be reproduced against `main`
commit-by-commit. The *tree* is identical, so functional claims remain testable; the **provenance** of
the mutation table does not, and §13 F5 shows one row of it is stale.

---

## 2. Files reviewed

Complete diff of the merge (`git diff --stat c176fae~1 c176fae`), 22 files, +3838/−93. The PR also
carries PR #177's earlier work, so the diff is larger than this assignment's scope.

Primary review targets, read in full:

- `scripts/lib/workflow_structure.mjs` (373 lines) — the shared reader
- `scripts/check_ci_integrity.mjs` (561 lines) — the new adversarial suite
- `scripts/check_workflow_structure.mjs` (+339), `scripts/check_test_registration.mjs` (+614)
- `scripts/check_suite_counts.mjs` (+82), `scripts/check_guard_wiring.mjs` (+61)
- `scripts/check_repo_hygiene.mjs` (+5), `scripts/report_coverage_transparency.mjs` (+138)
- `package.json`, `package-lock.json`, `.github/workflows/ci.yml`
- `CI_INTEGRITY_HARDENING_REPORT.md`, `PR_178_INDEPENDENT_REVIEW.md`, `docs/DOCUMENT_MAP.md`,
  `docs/qa/TEST_STRATEGY.md`, `audit/REVIEW_INDEX.md`

---

## 3. Tests independently executed

Everything below was run by me. Method: three isolated clones — a **working clone** at `c176fae`, a
**clean clone** with `npm ci` only (simulating the `documentation` CI job), and a **base clone** at
`1045442` for pre-existing-failure comparison. No mutation was made in the working tree; adversarial
edits were made in `/tmp` clones and reverted.

| Suite | Command | Result |
|---|---|---|
| Unit | `npm test` (functions) | **700/700 pass, 0 fail** |
| Callables | `npm run test:callables` | **19/19 pass, 0 fail** |
| Coverage | `npm run test:coverage` | **681/681**, lines **98.47 %**, branches **90.49 %**, funcs **98.12 %** |
| CI integrity | `node scripts/check_ci_integrity.mjs` | **75 assertions, 0 failures** |
| Reader selftest | `check_workflow_structure.mjs --selftest` | 31 assertions green |
| Registration | `check_test_registration.mjs --selftest` | 28 cases green |
| Suite counts | `check_suite_counts.mjs` | pins match (112/89/5/700/19) |
| Guard wiring | `check_guard_wiring.mjs` | 79 guards, all invoked |
| Repo hygiene | `check_repo_hygiene.mjs` | 685 tracked files, root clean |
| Doc map / links / onboarding / audit numbers | as named | all green |
| Coverage transparency | `report_coverage_transparency.mjs --check-docs` | OK, 5 documents, 5379/13175, 40.8 % |
| Build freshness | `check_build_freshness.mjs` | OK after `tsc` |

**Reported figures I was able to confirm exactly:** 700, 19, 681, 98.47/90.49/98.12, thresholds
90/80/90, zero exclusions, 5379/13175/40.8 %, 79 guards, 75 assertions, 132-case corpus (11 operators ×
12 iterations). **One reported figure is wrong** — 235 steps; the true count is **236** (§13 F6).

---

## 4. YAML parser security findings

### 4.1 Duplicate mapping keys — PASS (15/15)

Tested independently at every level named in the assignment. **All refused**, each with the key named
and **both** line numbers:

| Shape | Result |
|---|---|
| root-level `jobs` (second block at col 0) | refused — `duplicate key 'jobs' (first defined at line 3)` |
| duplicate job id | refused |
| duplicate job property (`runs-on`) | refused |
| duplicate `steps` | refused |
| duplicate step properties / `run` / `if` / `uses` | refused (all) |
| duplicate `permissions` at root | refused |
| nested `env:` variable | refused |
| **flow-style** mapping (`{runs-on: x, runs-on: y}`) | refused |
| **quoted** keys (`"runs-on"` vs `'runs-on'`) | refused |
| duplicate `name` / `on` at root | refused |

**Detection ordering is correct**: `refuseUnsupportedNodes` walks the AST *before* `document.toJS()`
(`workflow_structure.mjs:219` errors check, `:135` walk, `toJS` later), so duplicates are caught on
nodes, not after conversion collapses them. This satisfies the assignment's requirement that duplicate
detection happen "before information is lost."

### 4.2 Non-string duplicate keys — PARTIAL FAIL (see §13 F5)

Keys that are not JS strings (integers, booleans, null) are **not** detected, because the check guards
on `typeof key === "string"` (`workflow_structure.mjs:158`). The reference parser *does* reject them.

**Containment checked, and it is good**: a non-string key in a job or step position is caught by the
schema allowlist (`job 'a' has unknown key '1'`), so the gap is confined to free-form maps (`env`,
`with`, `permissions`) that this repository does not use with non-string keys. Impact is LOW, not HIGH.

### 4.3 YAML tags — PASS

Exact allowlist (`STANDARD_TAGS`, 14 entries), not a prefix check. Verified:

- `!!str`, `!!int`, `!!bool`, `!!binary`, `!!map`, `!!set`, `!!timestamp` → accepted (standard).
- `!!python/object`, `!!python/object/apply`, `!!js/function`, `!myorg/foo` → **refused** with the tag
  named.

The earlier prefix-based implementation would have failed on `!!python/object:os.system` (which is
spelled `tag:yaml.org,2002:python/...`). The exact set is the defensible choice the assignment asks
for.

### 4.4 Aliases, anchors, resource exhaustion — PASS

| Case | Behaviour |
|---|---|
| legitimate anchor + alias | **accepted**, 7 ms (correct — Actions supports these) |
| undefined alias | refused, `Unresolved alias` |
| circular alias `a: &a [*a]` | refused |
| alias bomb (10 levels) | refused — `Excessive alias count indicates a resource exhaustion attack` |
| 2000-deep nesting | refused cleanly (no hang, no OOM) |
| **reference parser at depth 1000** | throws raw `RangeError: Maximum call stack size exceeded` |

Notably the reader is **more robust than the reference** at pathological nesting: it surfaces a
`WorkflowParseError` where `yaml` throws an uncaught `RangeError`. No crash, hang, or memory growth was
observed in any case.

### 4.5 Syntax fidelity — PASS

Exact-value checks against expected strings: literal `|`, folded `>`, strip `|-`, keep `|+`
(`"a\n\n"` — correct), indentation indicator `|2`, multi-line double-quoted, escaped quotes, flow
sequences, flow mappings, CRLF, Unicode, and `#` inside a `run:` body preserved as shell. **No case
silently discarded content.**

One recorded behaviour change is correct and documented: a ` #` inside an *unquoted*
`${{ … }}` starts a YAML comment (spec-conformant). I confirmed the failure direction is safe — a
truncated `if:` evaluates to *conditional*, which is refused, never to "enabled."

---

## 5. GitHub Actions schema findings

I tested the assignment's full key list. **Correctly accepted:** `name`, `on` (all three forms, and
correctly *not* coerced to boolean under `schema: core` — the YAML 1.1 "Norway problem" is avoided),
`permissions`, `env`, `defaults`, `concurrency`, `jobs`, job `runs-on`, `needs`, `if`, `strategy`,
`matrix`, `continue-on-error` (both step and job level), `timeout-minutes`, `environment` (scalar and
mapping), `steps`, `uses`, `run`, `with` (free-form), `env` (free-form), `shell`,
`working-directory`. Reusable-workflow `uses:` at job level is handled.

### 5.1 FALSE POSITIVES — valid workflows refused (§13 F2, HIGH)

`JOB_KEYS` (`workflow_structure.mjs:89`) omits two documented job keys:

```
job 'build' has unknown key 'container'
job 'test'  has unknown key 'services'
```

Both are real, widely used GitHub Actions features (`jobs.<id>.container`, `jobs.<id>.services`). This
is exactly the class of defect the implementation set out to remove — the *previous* reader was
criticised for refusing valid YAML, and the new one refuses valid **Actions**.

### 5.2 FALSE NEGATIVES — invalid workflows accepted (§13 F3, MEDIUM)

Accepted although GitHub rejects them: a step with neither `run:` nor `uses:`; a job with no `steps`
*and* no `uses:`; a job with no `runs-on`; a step carrying **both** `uses:` and `run:`.

**Severity is bounded and I checked why**: in each case the gate information survives. A `uses`+`run`
step still exposes its `run:` to the gate detector; a job without `runs-on` still exposes its steps. So
these cannot *hide* a gate — they produce a red CI at GitHub's parser instead. That keeps them at
MEDIUM; they are not gate bypasses. `check_workflow_structure` catches the first two (verified live:
injected a dead step, guard reported `step 22 (line 444) has neither `run:` nor `uses:`), but **not**
missing `runs-on` or `uses`+`run`.

### 5.3 Boolean/string normalisation — PASS

`if` and `continue-on-error` are normalised to text at the boundary (`asText`). Verified `isNonBlocking`
behaves identically for `true`, `"true"`, `1` and `false`, `"false"`, `0`. `${{ … }}` expressions are
preserved verbatim.

---

## 6. Gate bypass findings — PASS

Every attack in the assignment, run against the real guard in an isolated clone:

| Attack | Result | Diagnostic |
|---|---|---|
| commented-out command | **blocked** | `CI never runs 'npm run test:callables'` |
| inline shell comment after `;` | **blocked** | same |
| `if: false` on the gate step | **blocked** | `step 12 (line 105) … is disabled` |
| `continue-on-error: true` on step | **blocked** | `… with continue-on-error` |
| disabled job (`if: false`) | **blocked** | `job 'functions' … is disabled` |
| duplicate `if` (enabled last) | **blocked** | `duplicate key 'if'` at read time |
| gate moved to another job | **blocked** | refused structurally |
| suite-count pin altered (19→18) | **blocked** by `check_suite_counts` | `pins 18 but … has 19` |
| new test in unregistered nested dir | **blocked** | `no npm script runs it` |
| test hidden in `support/` | **blocked** | `sits in a helper directory` |
| registered test file deleted | caught by count pins (2 problems) | defense in depth |
| `check_ci_integrity` unwired from CI | **blocked** by `check_guard_wiring` | `no workflow invokes it` |

I re-proved the three original defect classes still fail: C1 `if: false` → detected; C3 commented
command → detected; C3b inline comment → detected. Each mutation was reverted and `ci.yml` confirmed
byte-identical afterwards.

**No text-fragment success was found.** `invokes()` reduces each line to its executable part with a
quote-aware `shellCode()` (`check_test_registration.mjs:219-250`), so `echo x; # npm run …` does not
count. I verified this is load-bearing by restoring the old line-based logic: registration case 12b
then reports *"the guard PASSED — it cannot detect this defect."*

---

## 7. Dependency and supply-chain findings — PASS

Independently measured (not taken from the report):

| Item | Measured |
|---|---|
| Version | `yaml@2.9.1` exact in lockfile |
| Integrity | `sha512-3NxN8+78OdzbT7C/WjGsyfPAtJaN3FNDsWxv7Y7mcDsT/oOmgW8BpyQQFFBnvZE3j9Y2Sdz1ULFLezL7Eb2yFw==` |
| Tree | **1 package**; `dependencies: {}` — **zero transitive** |
| Install hooks | `hasInstallScript: false`; `yaml` scripts are build/test only, never run by `npm ci` |
| `npm ci` in empty dir | succeeds, **0 vulnerabilities** |
| Footprint | **1.3 MB** |
| Clean-clone install | `npm ci --ignore-scripts` then the full guard sweep: all green |

The implementation's reported 1.3 MB / zero-transitive figures are **accurate**. `npm ci` from the
lockfile reproduces deterministically.

**One structural observation (§13 F4):** `check_ci_integrity.mjs` loads its reference parser only from
`functions/node_modules` (`:370`), never the root install it was just given. This is the subject of the
next section and is the most consequential finding in this review.

---

## 8. The principal finding — the differential never runs in CI (§13 F1, HIGH)

`loadReference()` (`check_ci_integrity.mjs:368-381`) probes exactly two paths:

```js
path.join(root, "functions/node_modules/yaml/dist/index.js"),
path.join(root, "functions/node_modules/yaml/index.js"),
```

The `documentation` job — the only place this suite runs — installs **root** dependencies
(`ci.yml:410`, `npm ci --ignore-scripts`) and **never** `functions/`. I verified the step order and
confirmed there is no `working-directory: functions` install in that job.

**Reproduced in a clean clone simulating that job exactly:**

```
root node_modules present?    node_modules/yaml
functions/node_modules?       NO
differential: SKIPPED — functions/node_modules/yaml is absent
```

And with the one-line correction (adding the root path as a candidate):

```
differential: 236 steps cross-checked over 3 workflows, 0 mismatches;
mutation corpus: 45 accepted by both, 61 refused by both, 26 stricter, 0 accepted only here, 0 value differences
```

### Why this matters

1. **The primary safety net is dead in production.** The differential is the only mechanism that could
   catch the parser silently diverging from a trusted implementation. It is skipped on every CI run.
2. **The suite's own output is honest, but the framing is not.** The suite prints `SKIPPED` — good. But
   `ci.yml:434-437` advertises "plus a differential against a reference YAML implementation … asserting
   the dangerous asymmetry is zero," and the report presents the 235-step / 132-case numbers as the
   suite's evidence without disclosing that those numbers came from a *different job's* install and
   **never appear in CI**. The report does say SKIPPED is possible; it never checks whether skipping is
   the *permanent* state, which it is.
3. **The root dependency exists for this purpose.** `package.json` was added precisely so the guards
   have `yaml`. The suite then declines to use it. The dependency is currently load-bearing only for
   `workflow_structure.mjs`'s `import YAML from "yaml"`, not for the differential.

### Severity

**HIGH**, not CRITICAL: no gate can be bypassed as a result, and the suite still runs 75 real
assertions in CI. But a protection the PR claims to provide is not in effect on `main`, and the
documentation overstates coverage. This is a *false assurance* defect, which is the exact category this
whole assignment exists to eliminate.

---

## 9. Regression findings

| Check | Result |
|---|---|
| Unit 700/700, callables 19/19, coverage 681/681 | reproduced exactly |
| Coverage thresholds 90/80/90 | unchanged; enforced in `test:coverage` script |
| Coverage config touched by PR? | **no** (`git diff … functions/package.json` empty) |
| Exclusions | 0 |
| C1/C2/C3 original defects | still detected (re-proved) |
| Determinism | 3× unit runs, all 700/700 |
| `prd.json`, `requirement_file.md` | blob-identical |

**Two local failures investigated and classified correctly:**

- `check_lint_report` — fails with no Gradle artefact. Confirmed **pre-existing** at base `1045442`
  (no JVM in this environment). Report's characterisation is accurate.
- `report_dependencies` — fails in the review sandbox with `fuzzy@0.1.3 — no licence recorded`.
  I checked this precisely: at base *with a clean install* it **passes** (238 components), and at the
  PR head *with a clean install* it also **passes** (238 components). It fails only because a local
  `firebase-tools` (not in any manifest, `git status` clean) is installed in `functions/node_modules`,
  pulling in `fuzzy` and inflating the graph to 640 components. So the report's "pre-existing" label is
  **imprecise** — it is *sandbox contamination*, not a property of the base commit. The conclusion
  ("not a repository defect; lockfile deliberately not modified") is nonetheless **correct**, and CI's
  `Supply chain` job passes. Recorded as LOW documentation imprecision (§13 F7), not a defect.

**Could not be executed here (stated, not claimed as passing):** Gradle/Android compile and unit tests,
R8 release build, instrumented tests, Firebase emulator suites (Firestore/Storage/Auth), and
`check_lint_report`. No JVM, Android SDK, emulator or Firebase credentials are available. CI covers
them and is green on `c176fae`.

---

## 10. Branch protection findings

I **cannot read** protection settings: `GET /repos/.../branches/main/protection` → **403**
(`Resource not accessible by integration`). I state that plainly rather than inferring a setting.

`GET /repos/.../rulesets` → `[]` (readable, and empty).

**Three distinct claims, separated as the assignment requires:**

| Claim | Evidence | Verdict |
|---|---|---|
| CI checks **pass** | 11/11 green on `7090dbb` and on merged `c176fae` | **true** |
| CI checks are **required** | PR merged with `reviewDecision` empty and `reviews: 0`; failed runs reached `main` (see below); protection endpoint unreadable | **not evidenced — treat as NOT required** |
| Checks are **impossible to bypass** | depends on the above + admin policy; unverifiable at this permission level | **unknown / cannot be asserted** |

**The report's failed-run claim is partly imprecise.** It cites run `47157045954` on `2098b7d`. I
checked: that run id is on `32ccda93`, not `2098b7d`. `2098b7d` has its **own** failing CI run,
`47139530891`. Both commits produced a failed CI run *and* a green Deploy/Android run on the same SHA,
and both are ancestors. **The conclusion ("a failed commit is an ancestor of main") is correct**; the
run-id mapping in the report is wrong (§13 F6).

Operationally I observed that this very PR was merged with **zero reviews**, which is consistent with
no required approvals. I do not assert that a required-check rule is absent — I assert it is
**unproven**, and that the available evidence does not support "protected."

### Recommended settings (for an owner with admin rights; I changed nothing)

| Setting | Value |
|---|---|
| Require a pull request before merging | on, ≥1 approval |
| Require status checks to pass | the 8 `ci.yml` job names + `compile-and-test` from `android.yml` |
| Require branches to be up to date | on |
| Block force pushes | on |
| Block deletions | on |
| Include administrators | on — otherwise the rest is advisory |

**Verify with:** `gh api repos/OWNER/REPO/branches/main/protection` returning `200` with the expected
`required_status_checks.contexts`; and by opening a PR with a deliberately failing check and confirming
the merge button is disabled. Do not infer protection from a documentation file.

---

## 11. Documentation and PRD integrity

| Item | Finding |
|---|---|
| `prd.json` | **intact** — blob identical to pre-PR |
| `requirement_file.md` | **intact** — blob identical to pre-PR |
| `DOCUMENT_MAP.md` | points to 54 valid documents; guard green |
| `CI_INTEGRITY_HARDENING_REPORT.md` | substantially accurate; **three inaccuracies** (§13 F6) |
| Test counts | 75 / 79 / 61 / 700 / 19 / 681 — all reproduced |
| Coverage definitions | consistent; `--check-docs` passes across 5 documents |
| Known limitations | documented and truthful — see below |
| Android claims | **none made** — verified by grep; the report explicitly says Android is not executed |
| Deployment claims | **correct** — see below |

**Deployment claim verified independently.** The report states "No deployment occurred." I confirmed
this is true and *why*: `deploy.yml` triggers on `push: branches: [main]` only, so it never ran for the
feature branch. The `Deploy` run that *did* execute on merged `main` (`47176453641`) reported success,
but its job steps show `Install firebase-tools: skipped`, `Deploy: skipped`, and
`Report that nothing was deployed: success` — the credential is absent, so **nothing was deployed**, and
the workflow says so explicitly with a `::warning title=Nothing deployed::` annotation. **A skipped
deploy is not being reported as a success.** This is correct behaviour and the report describes it
truthfully.

---

## 12. Defects, ranked

### F1 — HIGH — differential never executes in CI
`scripts/check_ci_integrity.mjs:368-381` (`loadReference`). Only `functions/node_modules/yaml` is probed;
the `documentation` job installs root deps only, so the differential is **permanently SKIPPED** in the
only job that runs it. The suite's headline differential evidence has never run in CI, while
`ci.yml:434-437` and report §7 present it as an active protection.
**Reproduce:** clone clean → `npm ci` → `node scripts/check_ci_integrity.mjs` → `differential: SKIPPED`.
**Fix:** add `path.join(root, "node_modules/yaml/dist/index.js")` as the first candidate (verified: this
makes it run, 236 steps, 0 mismatches), and make SKIPPED a **failure** in CI (e.g. `--require-differential`
flag used by the workflow) so the protection cannot silently degrade again.

### F2 — HIGH — valid Actions keys `container` and `services` refused
`scripts/lib/workflow_structure.mjs:89` (`JOB_KEYS`). A workflow using either is rejected, turning the
`documentation` job red on a correct workflow. This is a false positive of exactly the kind the PR was
written to remove.
**Reproduce:** parse a job with `container: {image: node:22}` → `job 'build' has unknown key 'container'`.
**Fix:** add `container`, `services` to `JOB_KEYS`; add both as positive cases in
`check_ci_integrity.mjs` so the gap cannot silently return. Consider a broader review of `JOB_KEYS`
against the official schema (`jobs.<job_id>` also supports `environment`, `outputs`, `secrets` — present
— and `uses`/`with` — present).

### F3 — MEDIUM — invalid workflows accepted (false negatives)
No validation that a step has `run` **xor** `uses`, that a job has `runs-on` (unless it is a reusable
call), or that a job has `steps`. `check_workflow_structure` catches dead steps and empty jobs but not
missing `runs-on` or a step with both keys.
**Bounded:** `run:` survives in every case, so gate detection is unaffected — this cannot hide a gate.
**Fix:** add these three checks to the reader's schema pass; add B-cases for each.

### F4 — LOW — dead code and unused imports in the reader
`scripts/lib/workflow_structure.mjs:195` defines `resolveYaml()` which just `return YAML` and is **never
called**; its doc comment describes a fallback to `functions/node_modules` that does not exist.
`fs`, `path`, `fileURLToPath` are imported (`:62-64`) and **unused** (0 call sites).
**Fix:** delete all four. The misleading comment is worse than the dead function — it documents a
capability the module does not have.

### F5 — LOW — non-string duplicate keys not detected
`scripts/lib/workflow_structure.mjs:158` guards on `typeof key === "string"`, so `1:`/`1:` or
`true:`/`"true":` duplicates pass. Reference parser rejects them. **Contained:** schema allowlist
rejects non-string keys in job/step positions, so free-form maps are the only exposure and this repo
uses none.
**Fix:** drop the type guard and compare `String(key)`, or compare node values directly.

### F6 — LOW — three inaccuracies in the merged report
1. "235 steps" — true count is **236** (verified by counting steps across all three workflows).
2. Run-id mapping: `47157045954` is on `32ccda93`, not `2098b7d` (which has its own failing run,
   `47139530891`). The underlying conclusion — a failed commit is an ancestor of `main` — is correct.
3. §7.1 mutation table includes "restore block-body-by-indentation → caught by differential (`op4#9`)".
   That mutation belongs to the **old tokenizer**; the merged reader contains **zero** occurrences of
   `blockBody`, and `op4#9` does not appear in any current corpus run. The row is stale and cannot be
   reproduced against merged code.

### F7 — LOW — "pre-existing" label imprecise for `report_dependencies`
The local failure is caused by an extraneous local `firebase-tools` install, not by the base commit. At
base **and** at head, a clean install passes (238 components). The report calls it pre-existing; it is
environmental. The operative conclusion (not a repo defect; do not touch the lockfile) is right.

### F8 — INFORMATIONAL — latent fragility: `yaml` availability per job
Only `documentation` installs root deps. `supply-chain`, `secret-scan` and `functions` run guard scripts
without them. Today none of those guards imports `yaml`, so nothing breaks — verified
(`check_repo_hygiene`, `secret_scan` run fine without root `node_modules`). But a future guard that
imports the reader from one of those jobs will fail with an opaque `ERR_MODULE_NOT_FOUND` stack trace
rather than a diagnostic. The reader fails **closed** (exit 1), which is correct, but the message is a
raw Node trace.
**Fix:** either install root deps in every guard-running job, or have the reader catch its own import
failure and emit an actionable message.

### F9 — INFORMATIONAL — test-suite quality is genuinely good
Worth stating because it is load-bearing for this decision: I mutation-tested the suite and it is not
vacuous. A **reject-everything** parser fails 20 positives; an **accept-everything** parser fails 20
positives; removing the duplicate-key check fails B1–B9; removing the tag allowlist fails B16; removing
the schema allowlist fails B24/B25/B27. Each protection is independently load-bearing. The suite also
correctly asserts *valid* YAML is accepted (anchors, flow collections, `|2`, over-indentation), which is
the discipline that prevents a "reject everything" regression.

---

## 13. Consolidated correction plan

One change set, in priority order:

1. **Make the differential run and make its absence fatal** (`check_ci_integrity.mjs`): add the root
   `node_modules/yaml` candidate; add a `--require-differential` mode wired into `ci.yml` so a skipped
   differential fails the build. Rationale: a protection that silently disables itself is worse than
   none.
2. **Complete `JOB_KEYS`** (`workflow_structure.mjs:89`): add `container`, `services`. Add positive
   fixtures to `check_ci_integrity.mjs`.
3. **Close the false negatives**: require `run` xor `uses` per step; require `runs-on` or `uses` per
   job; require `steps` or `uses` per job. Add B-cases.
4. **Remove dead code** (`resolveYaml`, three unused imports) and the comment describing a
   non-existent fallback.
5. **Detect non-string duplicate keys** (drop the `typeof` guard).
6. **Correct the report**: 236 not 235; fix the run-id mapping; delete the stale `op4#9`/`blockBody`
   row; relabel `report_dependencies` as environmental, not pre-existing.
7. **Re-run the full sweep** and confirm `main` stays green.

None of these require reverting the merge; all are forward fixes.

---

## 14. What I could not execute, and why

| Not executed | Reason |
|---|---|
| Gradle / Android compile + unit tests | no JVM or Android SDK in this environment |
| R8 release build | same |
| Instrumented tests | no emulator/device |
| Firestore/Storage/Auth emulator suites | no Firebase CLI / emulator binaries |
| `check_lint_report` | requires `app/build/reports/lint-results-debug.xml` from a Gradle run |
| Reading branch protection | GitHub API returns **403** at this permission level |

All six are covered by CI, which is green on `c176fae`. **No unexecuted test is reported as passing
anywhere in this review.**

---

## 15. Final decision

### **REQUEST CHANGES**

The PR is **already merged**, so this decision should be read as: *the merged state is acceptable to
run on today, but two HIGH findings must be corrected before this implementation can be trusted to
protect production releases.*

Rationale — deliberately not "APPROVE WITH CONDITIONS":

- The approach is sound and the core protection is real. Duplicate keys are rejected at every level
  with excellent diagnostics; tags use an exact allowlist; aliases and resource exhaustion are handled;
  every gate-bypass attack I tried was blocked with the correct diagnostic; the dependency is clean and
  reproducible; the original three defects remain detectable; coverage and PRD integrity are intact;
  no deployment occurred and none is falsely claimed.
- But **F1 means the single most important verification in this design is not running in CI at all**,
  while both the workflow comment and the report describe it as active. And **F2 means the reader
  refuses valid Actions syntax** — the precise defect class the PR exists to eliminate, reintroduced in
  a new form.

Those are not conditions to attach later; they are defects in the state of `main`.

### The question I was asked to answer

> *"Would I confidently allow this CI integrity implementation to protect the production Skills
> Exchange repository and its future releases, based on independently reproduced evidence?"*

**Not yet — but it is close, and the gap is narrow and well understood.**

I would allow it **today** with two caveats understood: the guards do catch what they claim to catch
(verified across 15 duplicate shapes and 12 attack vectors), and nothing here can silently pass a
disabled gate. That is a genuine improvement over text matching and I would not advocate reverting it.

I would **not** yet sign off on the claim that the parser is continuously validated against a reference
implementation, because in CI it is not (F1). That is the difference between "we tested the parser once"
and "the parser is protected forever" — and the difference the report claims to deliver.

I would also not sign off on "the schema allowlist encodes valid Actions", because `container` and
`services` are refused (F2). A team that adds either will get a red build on a correct workflow and will
learn to distrust the guard — which is how guards get weakened.

**Concretely:** fix F1 and F2, add the four missing schema checks, delete the dead code, correct the
three report inaccuracies, and re-run. That is roughly a one-hour change set. On the evidence I
reproduced, I would then answer **yes**.

---

## 16. Evidence appendix — commands run

```
git diff --stat 7090dbb c176fae                    → empty (trees identical)
gh pr view 178                                     → MERGED, mergeCommit c176faef
node scripts/check_ci_integrity.mjs                → 75 assertions, 0 failures
node scripts/check_ci_integrity.mjs   (clean clone, root npm ci only)
                                                   → differential: SKIPPED
node scripts/check_ci_integrity.mjs   (+root yaml path)
                                                   → 236 steps, 0 mismatches, corpus 45/61/26/0/0
cd functions && npm test                           → 700 pass, 0 fail (×3, deterministic)
cd functions && npm run test:callables             → 19 pass, 0 fail
cd functions && npm run test:coverage              → 681 pass; 98.47 / 90.49 / 98.12
node scripts/check_suite_counts.mjs                → pins match
node scripts/check_guard_wiring.mjs                → 79 guards, all invoked
node scripts/report_coverage_transparency.mjs --check-docs
                                                   → 5379/13175 = 40.8 %, 5 docs OK
git rev-parse c176fae:prd.json  vs  c176fae~1:prd.json          → identical
git rev-parse c176fae:requirement_file.md vs c176fae~1:...      → identical
gh api repos/.../branches/main/protection          → 403
gh api repos/.../rulesets                          → []
gh run view 47176453641 --json jobs                → Deploy: skipped; "Report that nothing was deployed": success
```

Adversarial mutations were performed in isolated `/tmp` clones; the working tree was clean at the end
(`git status --porcelain` empty). No commit, push, merge, deploy, or settings change was made.
