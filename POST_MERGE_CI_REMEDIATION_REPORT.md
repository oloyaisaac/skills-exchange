# POST-MERGE CI INTEGRITY REMEDIATION

**Trigger:** `PR_178_INDEPENDENT_FINAL_REVIEW.md` (independent review, findings F1–F9)
**Remediated against:** `main` @ `c176fae` (PR #178 squash merge)
**PR #178:** merged 2026-12-03T18:40:25Z — **not** reopened or modified
**Branch:** `arena/15535ed2-skills-exchange` (continues the session branch; `main` merged in so the PR
diff contains only remediation)
**Deployment:** none. **Branch protection / rulesets:** not touched.

---

## 0. Scope and method

Two HIGH findings and seven lower ones were raised against merged code. This document records, for each:
what the review claimed, how I reproduced it, what I changed, and what I measured afterwards.

Every number below was produced by running the code in this repository. Where a figure could not be
measured in this environment it is marked **not executed** and the reason is given (§9). Nothing is
copied from the original report.

**Verification environments used throughout:**

| Environment | Purpose |
|---|---|
| Working tree (root + `functions/` installed) | full sweep |
| Clean clone, `npm ci` at root only | **simulates the `Documentation checks` job exactly** |
| Clean clone, root + `functions/` installs | regression suites |
| Base `1045442` | proving which failures pre-date the work |
| Controlled mutants | proving each protection is load-bearing |

---

## 1. F1 — HIGH — the differential never executed in CI

### The defect

`scripts/check_ci_integrity.mjs` resolved its reference parser from
`functions/node_modules/yaml` only. The only CI job that runs the suite is `Documentation checks`, which
installs the **root** package (`ci.yml:410`, `npm ci --ignore-scripts`) and never `functions/`. The
differential therefore reported `SKIPPED` on every CI run, while the workflow comment and the report
described it as an active protection.

### Reproduction (before the fix)

Clean clone, root install only, `functions/` absent — the real CI environment:

```
$ git show c176fae:scripts/check_ci_integrity.mjs > scripts/_probe.mjs
$ node scripts/_probe.mjs
  differential: SKIPPED — functions/node_modules/yaml is absent — the differential runs only
  where functions/ is installed (the `functions` CI job)
```

### The correction

1. **Resolution order** — the declared root dependency is tried first, because that is the one the
   guards install:

   ```js
   path.join(root, "node_modules/yaml/dist/index.js"),
   path.join(root, "node_modules/yaml/index.js"),
   path.join(root, "functions/node_modules/yaml/dist/index.js"),   // partly-installed checkout
   path.join(root, "functions/node_modules/yaml/index.js"),
   ```

2. **`--require-differential`** — a new flag that turns a missing reference into a **failure**. CI passes
   it; a local run without an install does not, and prints `SKIPPED (local run — not CI)` so the two
   states can never be confused.

3. **`REQUIRED-FLAG: --require-differential`** declared in the suite's own source, which
   `check_guard_wiring` now reads (see §8 — this came out of the self-audit, and closes a second-order
   hole the review did not find).

4. **`ci.yml`** invokes `node scripts/check_ci_integrity.mjs --require-differential`, with a comment
   explaining why the flag exists.

### Evidence (after the fix)

Same clean clone, same environment (root deps only, `functions/` absent):

```
$ node scripts/check_ci_integrity.mjs --require-differential
check_ci_integrity: OK — 95 assertions, 0 failures.
  parser positives: 26 · parser negatives: 49 · gate attacks: 17 · tree: 3
  differential: 236 steps cross-checked over 3 workflows, 0 mismatches;
  mutation corpus: 45 accepted by both, 62 refused by both, 25 refused only by this reader
    (stricter), 0 accepted only here (must be 0), 0 value differences (must be 0)
```

**236 steps compared, 0 mismatches** — measured, not asserted.

### The flag is not cosmetic

With the resolution paths reverted to the old `functions/`-only list, and the flag still passed:

```
- DIFFERENTIAL REQUIRED but unavailable — ... A differential that silently skips is a protection
  that does not exist
1 of 95 assertions failed.   (exit 1)
```

So the remedy is a red build, not a relabelled status.

### Proving the differential actually detects wrong interpretations

Two controlled mutants of the reader, each restored afterwards:

| Mutant | Result |
|---|---|
| drop the last step of every job (`slice(0, -1)`) | **fails** — `DIFF .github/workflows/ci.yml job functions: 12 steps vs 11` (and 5 more jobs) |
| truncate every `run:` body to 10 chars | **fails** — `DIFF ... step 4 run: "set -o pipefail\nnpm audit..." vs "set -o pip"` |

The first is the silent-content-loss class; the second is value corruption with an *unchanged* step
count, which a count-only check would miss. Both are caught.

---

## 2. F2 — HIGH — `container` and `services` were refused

### The defect

`JOB_KEYS` omitted two documented job keys, so a correct workflow that ran a job in a Docker image, or
alongside a database, turned the documentation job red — a false positive of exactly the kind PR #178
set out to remove.

### Reproduction (before the fix)

Old reader (`c176fae`), valid workflow:

```
$ node -e '...parseWorkflow("container: node:20 / services: db: postgres:16...")'
OLD: REFUSES -> job 'containerised' has unknown key 'container'
```

### The correction

`container` and `services` added to `JOB_KEYS`, with structure validation so that adding two keys does
not mean accepting anything beneath them:

- `CONTAINER_KEYS` = `image`, `credentials`, `env`, `ports`, `volumes`, `options` — matching the
  documented `jobs.<job_id>.container` form, including the bare-string short form (`container: node:18`),
  which is accepted.
- `SERVICE_KEYS` = `image`, `credentials`, `env`, `ports`, `volumes`, `options`, `command`, `entrypoint`
  for each `jobs.<job_id>.services.<service_id>`.
- `credentials` is validated as `{username, password}`; `env` stays free-form; **a service without
  `image:` is refused**, because it cannot start.

**`healthcheck` is deliberately excluded.** It is Docker *Compose* vocabulary; in an Actions service
container the health probe is expressed via `options: --health-cmd ...`. Adding an undocumented key
"just in case" would be the mirror image of the original defect.

### Tests added

Positives (the defect was a false positive, so a refusal-only suite could never have caught it):

| Test | Covers |
|---|---|
| A20 | `container` as a bare image string |
| A21 | `container` image + credentials |
| A22 | `container` env + ports + volumes + options |
| A23 | a single service with env/ports/options |
| A24 | multiple services, one with credentials and `command` |
| A25 | `container` + `services` + ordinary steps together |

Negatives:

| Test | Rejects |
|---|---|
| B36 | `container` that is a sequence |
| B37 | unknown `container` key (`shell`) |
| B38 | unknown `credentials` key (`user`) |
| B39 | `services` that is a sequence |
| B40 | a service with no `image:` |
| B41 | a service with `healthcheck` (undocumented) |

Also added to the reader's own selftest (13b/13c) and proven against a real `ci.yml` that contains a
containerised job (accepted by the new reader, refused by the old one).

---

## 3. F3 — MEDIUM — invalid workflows accepted (four additional schema checks)

The review named three shapes; the fourth (`reusable call + steps`) is the same family and is included.
All four are now refused **in the reader**, so every guard inherits the check from one place.

| # | Shape | Diagnostic |
|---|---|---|
| 1 | step with neither `run:` nor `uses:` | `step N has neither \`run:\` nor \`uses:\` — it can never do anything` |
| 2 | step with **both** `uses:` and `run:` | `step N has both \`uses:\` and \`run:\` — GitHub Actions runs exactly one of them` |
| 3 | job with no `runs-on:` | `job 'x' has no \`runs-on:\` — a job that is not a reusable-workflow call must declare a runner` |
| 4 | reusable call (`uses:`) that also sets `runs-on:` or defines `steps:` | `is a reusable-workflow call ... and cannot also set \`runs-on:\`` |

Tests **B42–B46**. The bounds are worth restating: none of these can hide a gate (`run:` survives in
every case), which is why the review rated the class MEDIUM and why they are enforced structurally
rather than being treated as a bypass.

A valid reusable-workflow call (`uses:` + `with:`, no `runs-on:`, no `steps:`) is **still accepted** —
verified, so the new checks do not break reusable workflows.

---

## 4. F4 — LOW — dead code and a misleading comment

Removed from `scripts/lib/workflow_structure.mjs`:

- `resolveYaml()` — defined, never called, and `return YAML` with a doc comment describing a fallback to
  `functions/node_modules` that did not exist. **The comment was the real defect**: it documented a
  capability the module did not have.
- Three unused imports: `node:fs`, `node:path`, `node:url` (0 call sites each).

Verified afterwards: the module loads, and the full suite is unchanged apart from the intended fixes.

**One dead branch was kept deliberately.** `check_workflow_structure.mjs` still checks for a step with
neither `run:` nor `uses:`, which the reader now refuses first — so it is unreachable today. It stays as
defence in depth, with a comment saying exactly that and where the behaviour is verified. Removing a
safety net because it is currently unreachable is how nets disappear.

---

## 5. F5 — LOW — non-string duplicate keys

The duplicate check guarded on `typeof key === "string"`, so `1:`/`1:`, `true:`/`"true":` and
`~:`/`null:` passed while the reference parser rejected them.

Now compared by scalar text identity (YAML resolves `1` and `"1"` to the same key), with non-scalar keys
still refused separately as complex keys.

```
duplicate key '1' (first defined at line 7)     ← 1:/1:
duplicate key 'true' (first defined at line 7)  ← true:/"true":
duplicate key 'null' (first defined at line 7)  ← ~:/null:
```

Tests **B47–B49**. Distinct keys in the same map still parse.

---

## 5b. F8 — INFORMATIONAL — the reader died with a raw stack trace

Only the `documentation` job installs root dependencies, but `supply-chain`, `secret-scan` and
`functions` all run guard scripts. Today no guard in those jobs imports the reader, so nothing breaks —
verified: the four reader consumers (`check_ci_integrity`, `check_guard_wiring`, `check_suite_counts`,
`check_test_registration`, `check_workflow_structure`) all run under `documentation`, which does
`npm ci` at root. But `yaml` is imported with a bare specifier, so the failure mode was:

```
node:internal/modules/package_json_reader:314
  throw new ERR_MODULE_NOT_FOUND(packageName, fileURLToPath(base), null);
Cannot find package 'yaml' imported from scripts/lib/workflow_structure.mjs
```

Exit 1 — correct, it fails closed — but the trace names the module, never the missing dependency or the
command that installs it. A future guard added to `secret-scan` would produce this and nothing else.

**Correction:** the import is now a guarded dynamic import that fails with the remedy:

```
workflow_structure: the `yaml` package is not installed, so no workflow can be read.
  This guard needs the ROOT dependencies — run `npm ci` at the repository root first.
  (A checkout with only `functions/` installed will not have it: `yaml` is a root dependency.)
```

Verified in a clone with no `node_modules` at all: exit 1, three lines, no stack trace. The package is
`"type": "module"` and every consumer imports it as ESM, so the top-level `await import` is valid
throughout — confirmed by importing the module and listing its four exports.

This is a real gap in my first pass: the remediation covered F1–F7 and the review's own §13 correction
plan stops at item 4, but F8 was listed as a finding and I had left it unaddressed.

## 5c. Documentation counts that had drifted

Found while reconciling the numbers in §9 against the living docs:

| File | Claimed | Measured | Note |
|---|---|---|---|
| `docs/qa/TEST_STRATEGY.md` | 234 production components | **238** | produced by `main` `c176fae` **and** this branch from a clean `functions/` install — the figure had drifted from the lockfile, not from any code change |
| `verification/reports/VERIFICATION_01.md` | SBOM 234 components | **238** | same |

Both corrected, with the measurement command and the clean-install caveat (a stray `firebase-tools`
reports 640 and fails on `fuzzy@0.1.3`; that is the sandbox-contamination case from §7).

`PR_178_INDEPENDENT_FINAL_REVIEW.md` still quotes 75 assertions and 31 reader-selftest assertions. Those
are **deliberately left as written**: the review is the defect record for a specific commit, and editing
it to match the fixed code would destroy the evidence of what was found.

## 6. F6 — LOW — corrections to `CI_INTEGRITY_HARDENING_REPORT.md`

Four claims corrected in place, each marked `CORRECTION (post-merge, …)` and left visible rather than
silently overwritten:

| Was | Now | Basis |
|---|---|---|
| "235 steps" | **236** | counted across all three workflows |
| failed run `47157045954` on `2098b7d` | on **`32ccda93`**; `2098b7d` is subject of run `47139530891` | both commits are ancestors of `main`, so the conclusion stands; the id/commit pairing was wrong |
| mutation row "restore block-body-by-indentation → op4#9" | replaced with a real, reproducible mutant | `blockBody` appears **zero** times in the merged reader — the row described the superseded tokenizer |
| differential skip described as a possibility | documented as **permanent in CI**, with the fix | §1 above |

A new preamble table separates the four evidence layers (original implementation / independent review /
post-merge remediation / new verification) so a reader can tell which claims are still current.

---

## 7. F7 — LOW — `report_dependencies` was mislabelled "pre-existing"

Measured three ways:

| Where | Components | Result |
|---|---|---|
| base `1045442`, clean install | 238 | **passes** |
| head, clean install | 238 | **passes** |
| review sandbox, stray local `firebase-tools` | 640 | fails — `fuzzy@0.1.3 — no licence recorded` |

So the failure is **sandbox contamination**, not a property of the base commit and not a repository
defect. The report's operative advice (do not modify the lockfile to hide it) was right; the label was
not. Corrected in the report; CI's `Supply chain` job passes.

---

## 8. Found during self-audit — a second-order hole the review missed

The review's recommendation was to add `--require-differential` to CI. That fixes today's behaviour but
not tomorrow's: **dropping the flag from `ci.yml` would silently return the suite to its permissive
mode, and every guard would stay green** — recreating F1 exactly.

Verified before fixing:

```
$ (remove --require-differential from ci.yml)
$ node scripts/check_guard_wiring.mjs
check_guard_wiring: OK (79 guard scripts, all invoked ...)     ← would have missed it
```

Correction: a new direction in `check_guard_wiring` — a guard that declares `REQUIRED-FLAG: <flag>` in
its source must be invoked **with** that flag. The requirement is declared in the guard itself, so
there is no second list to drift. Selftest extended (a guard invoked without its declared flag is
refused; one invoked with it is accepted). Proven by deleting the flag from `ci.yml`, which now fails:

```
✖ scripts/check_ci_integrity.mjs declares REQUIRED-FLAG --require-differential but no workflow
  invokes it with that flag. The guard would run in its permissive mode, which looks identical
  to a wired-up, strict check.
```

---

## 8b. Found during the second self-audit — "wired" accepted a no-op

Chasing whether the new `REQUIRED-FLAG` direction could be satisfied by printing rather than running, I
found the **same hole in the original direction 1**, present at `c176fae` and in my first pass:

```
$ (change the step to)  - run: echo node scripts/check_ci_integrity.mjs --require-differential
$ node scripts/check_guard_wiring.mjs
check_guard_wiring: OK (79 guard scripts, all invoked ...)     ← both versions passed
```

The check matched the guard's basename **anywhere in the workflow text**, so a step that merely printed
the command satisfied it. That is structurally the same defect as F1: a protection that looks present
and does nothing. It also meant the `REQUIRED-FLAG` protection added in §8 could have been satisfied by
`echo … --require-differential`.

Correction: both directions now require `node` in **command position** — start of a line, or after a
shell separator (`&&`, `;`, `|`, `then`, `do`, `else`). Verified against ten invocation forms:

| Form | Wired? |
|---|---|
| `node scripts/x.mjs --flag` | yes |
| `node ./scripts/x.mjs --flag` | yes |
| `npm ci && node scripts/x.mjs --flag` | yes |
| `cd x; node scripts/x.mjs --flag` | yes |
| `if true; then node scripts/x.mjs --flag; fi` | yes |
| `for …; do node scripts/x.mjs --flag; done` | yes |
| `node scripts/x.mjs` (no flag) | yes / **flag missing → refused** |
| `echo node scripts/x.mjs --flag` | **no** |
| `printf node scripts/x.mjs --flag` | **no** |
| `# node scripts/x.mjs --flag` | **no** |

Selftest extended with eleven invocation shapes (five that must be accepted, six that must be refused),
including the echo case, the `&&` form, the trailing comment, and the flag-on-a-later-line form. Both
mutants were then checked: removing the newline separator, and removing comment stripping, each make the
selftest fail — so the cases are load-bearing rather than decorative.

This is a pre-existing defect, not one created by the remediation — but it was materially weakening the
protection §8 added, so it is fixed here rather than noted and left.

**All three directions were then fixed again, because two regex-based attempts were wrong.** Parsing
"did this command actually run" with a single regex failed in both directions: allowing anything later on
the line let `node scripts/x.mjs; echo --flag` pass, and anchoring the line then rejected legitimate
`npm ci && node …` and `NODE_OPTIONS=x node …`. The check now parses shell commands — split on newline,
`&&`, `||`, `;`, `|`, `then`/`do`/`else`, strip trailing comments and leading `VAR=value` assignments, and
require one segment that starts with `node`, names the script, and carries the flag as its own argument.
A missing newline separator initially collapsed an entire `run: |` block into one segment and made every
guard look unwired — caught immediately, and covered by the selftest case list below.

**Direction 2 had the same hole, and I missed it on the first pass.** Fixing directions 1 and 1b but not
2 left the guard inconsistent — a fix that looks complete and is not. Verified against the code as first
pushed:

```
$ (the step becomes)  - run: echo node scripts/check_workflow_structure.mjs --selftest
$ node scripts/check_guard_wiring.mjs
check_guard_wiring: OK (79 guard scripts, all invoked ...)     ← passed
```

Direction 2 exists to prove a selftest has *run*, because "the guard runs" and "the guard has been shown
to fail" are different properties. A printed selftest proves neither, so this was the worse of the three
holes. All three directions now share the command-position rule, and the selftest covers the echoed
selftest case. Re-checked afterwards that **all 61 real `--selftest` invocations in `ci.yml` still
match**, so the tightening did not break any legitimate call.

*(Not a defect: `check_suite_counts` pins read live, parsed step bodies and have since R16-4. I
re-tested the echoed-gate mutation and it is not a bypass — the gate step runs under `set -o pipefail`
with a `grep -E "^# (pass|fail) "` filter, so an echoed command produces no matching line and exits 1.
Measured both ways.)*

## 8c. The same defect in a guard that protects production — the worst instance

Last round I claimed the "text matching stands in for execution" class was closed "across every direction
of every guard that does it". Checking that claim rather than trusting it, I audited every guard that
decides whether a command runs. Most were already sound: `check_suite_counts` reads live parsed step
bodies (R16-4), `check_test_registration` parses the workflow, and `check_ci_integrity`'s gate attacks run
against mutated fixtures rather than the real file.

**`check_deploy_ref_gate` was not sound, and it guards the deploy path.** It found the deploy ancestry
gate by substring:

```js
line.includes("merge-base") && line.includes("--is-ancestor")
```

so this satisfied it:

```yaml
if ! echo git merge-base --is-ancestor "$target" origin/main; then
```

The shell **prints** the line and exits 0, so the gate reports success without ever asking whether the
ref is on `main` — the one check that keeps an unreviewed ref off production. Measured:

| Guard | Echoed-gate mutant |
|---|---|
| `check_deploy_ref_gate` | **passes** |
| `check_guard_wiring` | passes |
| `check_workflow_structure` | passes |
| `check_ci_integrity` | passes |
| `check_deploy_runbook` | passes |

and at runtime: `gate passes silently -- BYPASS IS REAL`.

### Correction

The command parsing added for §8b is now a shared module, `scripts/lib/shell_commands.mjs`, used by both
guards — `runsScript`, `runsWithFlag` (node scripts) and `runsCommand` (shell tools). The deploy gate is
found only by a command that actually invokes `git merge-base --is-ancestor`.

It also had to handle the shell keywords in front of the command — `if ! git …` parsed as starting with
`if`, which made the real gate look absent and broke the guard on the first attempt. `if`/`elif`/`while`/
`until`/`!` are now stripped before the command word.

### The selftest case that did not discriminate

My first selftest fixtures were **invalid evidence**. They omitted the `cat-file` check, so the audit
returned one problem for an unrelated reason and the assertion passed even with substring matching
restored — the case could not tell the fix from the bug it replaced. Reverting the fix did not fail the
selftest, which is how I noticed.

Fixtures now include a valid `cat-file` line, and the assertion checks the **message** ("reachable from
main"), not just the count. Re-running the mutant then fails properly:

```
FAIL a gate that is only echoed gate was not reported as missing: got []
FAIL a gate that is only gate on a later unrelated line was not reported as missing: got []
check_deploy_ref_gate --selftest: 2 failed
```

This is the third time in this remediation that an assertion passed for the wrong reason. It is worth
naming as a pattern: a test that counts problems can be satisfied by an unrelated problem, so where a
guard has several independent rules, the assertion has to name the rule.

## 8d. Completing the audit of every workflow-reading guard

§8c claimed the class was closed after fixing the deploy guard. This time the claim was checked by
enumerating every guard that reads a workflow and testing each against an `echo`-style mutant, rather
than by assertion. The result is that the class IS closed, but for a less tidy reason than "all of them
now parse": most of them never had the defect.

| Guard | How it decides | Echo-style mutant |
|---|---|---|
| `check_guard_wiring` | parsed commands (`runsScript`/`runsWithFlag`) | **blocked** (fixed in §8b) |
| `check_deploy_ref_gate` | parsed command (`runsCommand`) | **blocked** (fixed in §8c) |
| `check_suite_counts` | live parsed step bodies, disabled jobs and comment lines skipped (R16-4) | blocked — never had the defect |
| `check_test_registration` | live bodies; line reduced to its executable part, so a gate inside a comment or after a separator is not counted | blocked — never had the defect |
| `check_deploy_runbook` | compares the runbook against the workflow header | n/a — answers a documentation question, not "did it run" |
| `check_build_freshness` | compares compiled output to source; names `ci.yml` only in a comment | n/a — does not read workflows |
| `check_ci_integrity` | mutates fixtures and asserts the guard's verdict | n/a — tests its own readers, not the live file |

**One near-miss worth recording.** The callables gate can be kept green at runtime without running the
suite, by replacing the command with a fabricated log:

```yaml
echo "# tests 19" > /tmp/callables.log; echo "# pass 19" >> …; echo "# fail 0" >> …
grep -qx "# fail 0" /tmp/callables.log
grep -qx "# pass 19" "/tmp/callables.log"
```

Measured: the **step exits 0** and no test runs. The `set -o pipefail` + `grep` scaffold does not protect
against this on its own — it only protects against an `echo` that leaves the log empty. What catches it is
`check_test_registration`, which fails with `CI never runs \`npm run test:callables\``. So the defence
here is the static gate check, not the shell. That is worth knowing before anyone edits the gate step:
the shell scaffold is not the safety net; the guard is.

## 9. Regression and integration verification

All commands run in this environment. Nothing below is copied from a previous report.

| Check | Command | Result |
|---|---|---|
| Unit (×3, determinism) | `npm test` | **700 / 700 / 700**, 0 fail each |
| Callables | `npm run test:callables` | **19 pass**, 0 fail |
| Coverage | `npm run test:coverage` | **681 pass**; lines **98.47 %**, branches **90.49 %**, funcs **98.12 %** |
| Coverage thresholds | `functions/package.json` | **90 / 80 / 90 — unchanged**, and `functions/` untouched by this work |
| CI integrity | `check_ci_integrity.mjs --require-differential` | **95 assertions, 0 failures** |
| Reader selftest | `check_workflow_structure.mjs --selftest` | **35 assertions** |
| Registration | `check_test_registration.mjs --selftest` | **28 cases** |
| Suite counts | `check_suite_counts.mjs` | pins match (112/89/5/700/19) |
| Guard wiring | `check_guard_wiring.mjs` (+selftest) | 79 guards, all invoked, flags honoured |
| Repo hygiene / doc map / links / onboarding / audit numbers | as named | all green |
| Coverage transparency | `report_coverage_transparency.mjs --check-docs` | 5379 / 13175 = 40.8 % over 5 docs |
| Build freshness | `check_build_freshness.mjs` | OK after `tsc` |
| `report_dependencies` | clean install | **passes**, 238 components |

**Full guard sweep** (every `scripts/check_*.mjs`, `secret_scan.mjs`, `report_*.mjs`; selftest then live):
only `check_lint_report` fails, and only because no Gradle lint artefact exists here.

### Gate bypass protections still effective (re-tested after every change)

| Attack | Result |
|---|---|
| `if: false` on the gate step | blocked |
| gate command commented out | blocked |
| `echo x; # npm run test:callables` (inline comment) | blocked |
| whole job disabled | blocked |
| suite-count pin altered (19→18) | blocked by `check_suite_counts` |
| `check_ci_integrity` unwired from CI | blocked by `check_guard_wiring` |
| `--require-differential` removed | **blocked** (new) |

### Schema validation not weakened

Re-verified after adding `container`/`services`: `runs_on` typo, unknown job key, unknown step key
(`runn`), unknown top-level key, unknown key inside `container`, unknown key inside a service, and
duplicate keys inside `container` are **all still refused**.

---

## 10. Files changed

| File | Change |
|---|---|
| `scripts/lib/workflow_structure.mjs` | +`container`/`services` with structure validation; four semantic checks (F3); non-string duplicate keys (F5); dead code and unused imports removed (F4) |
| `scripts/check_ci_integrity.mjs` | root-first reference resolution (F1); `--require-differential`; `REQUIRED-FLAG` declaration; 20 new assertions (A20–A25, B36–B49) |
| `scripts/check_guard_wiring.mjs` | declared `REQUIRED-FLAG` must be present at the call site; command parsing so a printed command is not "wired"; selftest cases |
| `scripts/lib/shell_commands.mjs` | **new** — shared command parsing (`runsScript`, `runsWithFlag`, `runsCommand`) |
| `scripts/check_deploy_ref_gate.mjs` | the deploy ancestry gate must be a command that RUNS, not text that mentions one (§8c) |
| `scripts/check_workflow_structure.mjs` | selftest fixtures updated for the now-required `runs-on:`; container/services and semantic cases (13b–13e); dead-branch comment |
| `.github/workflows/ci.yml` | invokes the suite with `--require-differential`, with rationale |
| `CI_INTEGRITY_HARDENING_REPORT.md` | four corrections + evidence-layer preamble |
| `docs/DOCUMENT_MAP.md` | registers `PR_178_INDEPENDENT_FINAL_REVIEW.md` and this report |
| `docs/qa/TEST_STRATEGY.md`, `verification/reports/VERIFICATION_01.md` | supply-chain component count corrected 234 → **238** (see §5c) |

**Preserved, verified byte-identical to `main`:** `prd.json` (`e9e32993…`), `requirement_file.md`
(`2296066a…`), all of `functions/`, and every existing test file.

---

## 10b. A verification mistake worth recording

While confirming the merged result, I cloned "main" from the local repository and concluded the deploy-gate
fix had not landed. That was wrong, and the way it was wrong is instructive:

* `git clone /home/user/skills-exchange` copies the **local** `main` ref, which was stale at `d97d3eb`.
* GitHub's `main` was `651d5bf` and did contain the fix.
* The local clone therefore re-ran the *old* code, and the `echo`-mutant "bypassed" — reproducing the
  pre-fix behaviour correctly, on the wrong tree.

The same mistake would invalidate any verification of "what shipped", because the artefact under test
would not be the artefact deployed. Verification of `main` in this report was redone against
`https://github.com/oloyaisaac/skills-exchange.git`:

| Check on real `main` (`651d5bf`) | Result |
|---|---|
| `shell_commands.mjs` present | yes |
| `check_deploy_ref_gate` uses `runsCommand` | yes |
| echoed deploy gate | **blocked** |
| echoed integrity guard | **blocked** |
| flag moved into a separate `echo` | **blocked** |
| `check_ci_integrity --require-differential` | 95 assertions, 0 failures; 236 steps, 0 mismatches |
| unit / callables / coverage | 700 / 19 / 681 @ 98.47 · 90.49 · 98.12 |
| full guard sweep | green except `check_lint_report` (needs Gradle lint XML) |

Every numeric claim in this report was then re-read off the shipped code: 95 assertions (26/49/17/3),
236 steps, 35 reader-selftest assertions, 79 guards, 238 components, 5379/13175. All match.

## 11. Remaining limitations

| Not executed here | Reason |
|---|---|
| Gradle / Android compile, unit tests, R8 release build | no JVM, no Android SDK |
| Instrumented tests | no emulator or device |
| Firestore / Storage / Auth emulator suites | no Firebase CLI or emulator binaries |
| `check_lint_report` | requires `app/build/reports/lint-results-debug.xml` from a Gradle run |
| Reading branch protection | GitHub API returns 403 at this permission level |

These are covered by CI. Nothing in this report claims any of them passed.

**Not attempted, by instruction:** merging, deploying, force-pushing, or changing branch protection or
rulesets. `main` protection remains unproven — the same three-way distinction from the review holds:
checks *pass* (verified), checks are *required* (not evidenced), checks are *impossible to bypass*
(unverifiable here).

---

## 12. Completion status

| Requirement | Status |
|---|---|
| F1 fixed; differential executes in CI | **done** — 236 steps, and a missing reference is now a failure |
| F2 fixed; `container`/`services` accepted | **done** — 6 positives, 6 negatives |
| Four additional schema findings resolved | **done** — B42–B46 |
| Dead code and misleading comments removed | **done** — plus one unreachable branch kept and documented |
| Gate-bypass protections still effective | **done** — 7 vectors re-tested |
| "Wired" cannot be satisfied by a no-op | **done** — pre-existing hole, found by self-audit and fixed (§8b) |
| The deploy gate cannot be neutralised by `echo` | **done** — production-path bypass, found and fixed (§8c) |
| Every workflow-reading guard audited | **done** — enumerated and tested, not asserted (§8d) |
| Regression and mutation tests pass | **done** — mutants caught in both directions |
| Coverage thresholds enforced | **done** — 90/80/90, untouched |
| Documentation accurate | **done** — four corrections, layered preamble, two drifted counts re-measured (§5c) |
| F8 addressed | **done** — actionable diagnostic, still fails closed (§5b) |
| F9 (suite is not vacuous) | **re-confirmed** — mutants caught in both directions (§1); not a defect, no change needed |
| `prd.json` / `requirement_file.md` preserved | **done** — byte-identical |
| One consolidated PR open | see PR |
| CI green on the exact final head | see PR |
| No merge, no deployment | **true** |

**Final commit SHA:** recorded in the PR description at push time (a commit cannot contain its own SHA).
**PR:** opened against `main` from `arena/15535ed2-skills-exchange`.
