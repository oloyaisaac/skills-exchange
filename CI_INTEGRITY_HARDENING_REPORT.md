# CI INTEGRITY HARDENING — WORKFLOW PARSER, GATE ARCHITECTURE, AND REPOSITORY PROTECTION

**PR:** #178 · **Branch:** `arena/15535ed2-skills-exchange` · **Base:** `main` (`1045442`)
**Predecessor:** `POST_PR177_GUARD_HARDENING_REPORT.md` (PR #177 delivered C1/C2/C3)
**Review that prompted this:** `PR_178_INDEPENDENT_REVIEW.md` (APPROVE WITH CONDITIONS)

> **How to read this document after the post-merge remediation.** It is deliberately layered, and the
> layers are not equally current:
>
> | Layer | What it is | Still authoritative? |
> |---|---|---|
> | **Original implementation evidence** | What the PR #178 author measured and believed | Only where not superseded |
> | **Independent review findings** | `PR_178_INDEPENDENT_FINAL_REVIEW.md` (F1–F9) | Yes — this is the defect record |
> | **Post-merge remediation** | `POST_MERGE_CI_REMEDIATION_REPORT.md` | Yes — current behaviour |
> | **New verification results** | Re-measured during remediation | Yes |
>
> Four claims below have been corrected in place and marked `CORRECTION (post-merge, …)`. They are left
> visible rather than deleted: a report that quietly rewrites its own errors cannot be audited, and the
> errors are themselves evidence about how the original work was verified.


---

## 1. What this work is about

PR #177 replaced substring matching in three CI guards with a structured reader of the workflow YAML.
The independent review of that work then found that the *replacement* had a hole: it accepted duplicate
keys, so a file GitHub refuses to run could be read as a valid graph with every gate present. It also
found that top-level content outside `jobs:` was silently discarded.

That is the same class of bug the original work existed to remove — a check that cannot tell "this
gate runs" from "this text appears". This report covers the follow-up: making the reader trustworthy,
proving it adversarially, and establishing the true state of repository protection.

The governing rule throughout: **an invalid workflow must never be read as valid, and a disabled or
misplaced gate must never be reported as running.**

---

## 2. Findings, and what each one actually was

### 2.1 Duplicate keys (review §3.1) — confirmed, and worse than reported

Reproduced against the reader at `cf0dea4`. Six shapes were accepted, all of them refused by a
reference YAML parser and by GitHub Actions:

| Shape | Reader at `cf0dea4` | `yaml@2.9.1` |
|---|---|---|
| duplicate top-level `jobs:` block | accepted, last wins | refused |
| duplicate job id | accepted | refused |
| duplicate `run:` on one step | accepted | refused |
| duplicate `if:` on one step | accepted | refused |
| duplicate `name:` on one step | accepted | refused |
| duplicate key in a nested `with:` mapping | accepted | refused |

The consequence is concrete: a workflow with a **live** gate step and a second, duplicated
`if: false` copy resolved to whichever value came last. If the disabled copy came last, every guard
reported the gate present while GitHub would have skipped it — or, because GitHub rejects the file
outright, run nothing at all and shown no checks. Either way the guards were green on a workflow that
does not execute the gate.

### 2.2 Silently discarded top-level content (review §3.3) — the review was right that something is
lost, and **wrong about the mechanism**

The review said `:418-420` ("trailing content could not be read") was *unreachable at the top level*.
Re-tested: **it is reachable** — a top-level sequence entry hits it and is refused.

The real defect is in the *projection*: `parseWorkflow` returned only `document.jobs`, so every other
top-level key was parsed and then thrown away. A second `jobs:` block at column 0 was consumed by the
mapping loop and never checked — not because the trailing guard is dead, but because nothing ever
looked at what the top level contained.

`PR_178_INDEPENDENT_REVIEW.md` §3.3 has been corrected in place, with the correction marked rather
than silently rewritten.

### 2.3 A third defect the review did not find — the reader refused legal YAML

Found while choosing the parser (§4). The hand-written reader **rejected workflows GitHub runs**:

- anchors and aliases (documented GitHub Actions features);
- flow collections (`steps: [{run: g}]`);
- block-scalar indentation indicators (`run: |2`);
- leading document markers, multi-line quoted scalars.

This is a false positive, not a protection. It blocks valid CI, and the pressure it creates is to
weaken the guard — which is how the protections get lost.

### 2.4 The original three guard defects (C1/C2/C3) — re-proved, not assumed

Re-run on this branch after all changes, each temporary edit restored and verified with `tsc`:

| Defect | Injection | Result before fix | Result now |
|---|---|---|---|
| C1 — disabled step reads as present | `if: false` on the gate step | guard passed | **refused** (4 problems) |
| C2 — wrong job | gate moved out of its job | guard passed | **refused** (4 problems) |
| C3 — commented command | gate command commented out | guard passed | **refused** (3 problems) |

---

## 3. Root causes

Three distinct causes, not one:

1. **Text was treated as structure.** The original guards searched file text (C1–C3). Fixed in #177.
2. **The structure was built by a second, unvalidated YAML implementation.** PR #177's reader was
   correct on what it claimed, but it was a hand-written YAML subset parser — a specification with
   years of edge cases — and it had no duplicate-key handling at all.
3. **The result was a projection, not the document.** Even a correct parse was reduced to `{ jobs }`,
   so anything outside `jobs` could not be checked by construction.

Cause 3 is the subtle one. It is why "the trailing guard exists" was not the same as "trailing content
cannot be lost": the guard could fire, and the content could still be dropped by the projection.

---

## 4. The parser decision, with measurements

The assignment required an explicit choice between *harden the custom parser* and *adopt an established
parser plus duplicate-key rejection plus schema validation*, "choosing the safer maintainable option".
Both were built. The measurement that decided it is this:

**The two implementations fail in disjoint directions.**

| Property | Hand-written reader | `yaml@2.9.1` + schema allowlist |
|---|---|---|
| duplicate keys | **accepted** (last-value-wins) | refused, with key and line |
| multi-document input | refused | refused |
| tab indentation | refused | refused |
| alias bomb | n/a (aliases refused) | refused (`maxAliasCount`) |
| **legal anchors/aliases** | **refused** (false positive) | accepted, correctly expanded |
| **`runs_on` / `runn` typos** | **accepted** (false negative) | **accepted** — needs the allowlist |
| **step with neither `run` nor `uses`** | **accepted** | **accepted** — needs the allowlist |
| **`!!python/object` tag** | refused | **accepted** as a plain value — needs a tag check |
| flow collections, `\|2`, multi-line quotes | refused | accepted |

Neither is a superset. But they are wrong about *different* things, and one of them is a general-purpose
YAML implementation maintained against a specification:

- **YAML syntax** → the library. A second implementation of a spec with this many edge cases is a
  standing liability, and the evidence is that mine refused valid input on the first day it was tested.
- **What a GitHub Actions workflow is** → this repository. `runs_on`, `runn`, a step with neither `run`
  nor `uses`, custom tags — a YAML parser cannot know these, and does not.

So the reader is now a thin, reviewed layer: `yaml` parses, then three checks only this codebase can
make. The dependency is one package, **1.3 MB, zero transitive dependencies**, declared in the new root
`package.json` and pinned by `package-lock.json`. This is the "do not introduce unnecessary
dependencies — but do not preserve a custom parser merely because it has already been written" case:
the dependency replaces ~250 lines of YAML mechanics with a maintained implementation, and the code that
remains is the part that was ever repository-specific.

**Net effect on the reader: 620 lines → 373**, and the 373 are policy, projection and diagnostics.

### 4.1 Cost, stated plainly

The `Documentation checks` job previously installed nothing and ran on a bare clone. It now runs
`npm ci --ignore-scripts` before the guards. That is a real cost — one install step and a lockfile to
review — and it is why the decision was measured rather than assumed. The alternative was keeping a
parser that refused valid workflows.

---

## 5. The reader as built

`scripts/lib/workflow_structure.mjs` — `parseWorkflow(text, source)` → `{ source, jobs }`, or a
`WorkflowParseError` carrying `source`, `line` and a `reason` naming the construct.

**Order of checks:** parse → library errors → node walk (tags, merge keys, complex keys, duplicate
keys) → root shape → top-level key allowlist → job/step key allowlists → projection.

**Duplicate keys** are detected by walking every mapping node, not by the library's own `uniqueKeys`.
That was a deliberate choice: the library's message is `Map keys must be unique`, which names neither
the key nor the first occurrence. The repository's diagnostic is:

```
fixture.yml:8: duplicate key 'jobs' (first defined at line 1) — YAML mappings require unique keys,
and GitHub Actions rejects the whole workflow when one repeats
```

Every level is covered because every mapping node is walked: workflow, `jobs:`, a job, `steps:`, a
step, and nested `with:`/`env:` maps.

**Schema allowlists** (`TOP_LEVEL_KEYS`, `JOB_KEYS`, `STEP_KEYS`) refuse keys GitHub rejects. `env`,
`with` and `permissions` are deliberately free-form — they are open sets of user-chosen names — while
everything else is closed.

**Fail closed.** There is no partial result. Any failure throws; nothing is returned.

**Contract preserved.** The guards consume `{ jobs: { id: { line, name, if, continueOnError, uses,
steps: [{ index, number, line, name, uses, run, if, continueOnError }] } } }`. `if` and
`continue-on-error` are normalised to text at the boundary, because the guards compare them as strings
(`evaluatesToAlways`, `isNonBlocking` are unchanged).

### 5.1 One deliberate behaviour change

In an **unquoted** scalar a ` #` begins a YAML comment — including inside `${{ … }}`. The previous
reader treated expressions as opaque. The library follows the specification, and so does the reference
parser. This is recorded rather than papered over, along with why it is safe: a truncated `if:` reads as
*conditional*, which is **refused**, never as enabled. No workflow in this repository puts a `#` inside
an expression. Quoting preserves it, and that is tested both ways.

### 5.2 One correctness fix the library prompted

The old selftest asserted that `|+` (keep chomping) yields `"npm test\n"`. That is wrong — keep
preserves every trailing newline (`"npm test\n\n"`). The expectation was corrected rather than
preserved for compatibility.

---

## 6. Gate architecture

One shared interface, no guard reimplementing text matching:

```
parseWorkflow ──► auditWorkflow (check_test_registration)  ← registration + gate presence
               ├─ suiteCounts   (check_suite_counts)      ← pins live in enabled blocking steps
               └─ wiring        (check_guard_wiring)      ← every guard invoked, selftests run
```

`check_test_registration.mjs` now guards its module entry (`import.meta.url` vs `process.argv[1]`), so
`auditWorkflow` can be imported by the adversarial suite without executing the whole registration
sweep — before this, importing it ran the guard and printed its verdict as a side effect.

**A defect found while building the suite (`C13`).** `invokes()` skipped lines that *started* with `#`
but not trailing comments, so `echo "never"; # npm run test:callables` counted as running the gate — the
C1 class of defect, one layer further in. Fixed with a quote-aware `shellCode()` that strips comments
without touching `#` inside quotes or `a#b`.

Verified by mutation, not by assertion: with the old `invokes()` restored, the new registration case
**12b** reports *"the guard PASSED — it cannot detect this defect"*; with the fix it fails for the
intended reason. The fix is therefore load-bearing, and the case is not decorative.

---

## 7. Adversarial suite — `scripts/check_ci_integrity.mjs`

Each guard already had a selftest proving it refuses *its* defect. None proved the composition. This
suite attacks the whole stack and asserts **the intended diagnostic**, not a bare exit code (a guard
that fails for an unrelated reason is not evidence).

**Measured counts, derived from execution, not typed:**

```
check_ci_integrity: OK — 75 assertions, 0 failures.
  parser positives: 20 · parser negatives: 35 · gate attacks: 17 · tree: 3
  differential: 235 steps cross-checked over 3 workflows, 0 mismatches;
  mutation corpus: 46 accepted by both, 60 refused by both, 26 refused only by this reader (stricter),
  0 accepted only here (must be 0), 0 value differences (must be 0)
```

> **CORRECTION (post-merge).** The block above is preserved as originally printed: **75 assertions**
> (20 / 35 / 17 / 3) and **235 steps**. As shipped at `c176fae` the suite is **75 assertions** and the
> true step count is **236**; the differential's skip in CI meant the corpus counts shifted between
> environments. After the remediation the suite reports **95 assertions** (26 / 49 / 17 / 3) and
> **236 steps**. Current output lives in `POST_MERGE_CI_REMEDIATION_REPORT.md` §1; this block is left
> as-is because it is evidence of what the original run printed.

**Composition of the 75** (as shipped; now **95** after the remediation added A20–A25, B36–B49 — see
`POST_MERGE_CI_REMEDIATION_REPORT.md` §2–§5):

- **20 positives** — valid YAML and valid Actions parse to what a reader would read: quotes, escapes,
  literal/folded chomping, anchors, flow collections, expressions, CRLF, `${{ }}`, over-indentation.
  Positives are mandatory: a parser that rejects everything must not pass.
- **35 negatives** — duplicate keys at every level, multiple documents, stray top-level keys, custom
  tags, merge keys, complex keys, tabs, `runs_on`/`runn` typos, bare-string steps, missing `jobs:`,
  unterminated quotes, and a `run:` body line dedented to the header column (the silent-loss shape).
- **17 gate attacks** — `if: false`, `${{ false }}`, conditional `if:`, `0`, `continue-on-error` on step
  and job, commented command, renamed command, deleted step, disabled job, missing job, command only in
  a trailing comment, gate moved to another job, duplicate `if:` whose last value reads enabled, and an
  alias carrying `if: false`.
- **3 tree** — every workflow in the repository parses.

**Differential.** Against `yaml@2.9.1`: all **236** steps across the three workflows cross-checked field
by field (0 mismatches), plus a 132-case deterministic mutation corpus. The assertion that matters is
the **dangerous asymmetry — "we accept, the reference refuses" — which must be 0**, and is. Cases
refused only by this reader are the safe direction (schema and tag policy).

> **CORRECTION (post-merge, independent review F1/F6).** This section previously reported **235** steps
> and described the skip as a benign possibility. Both were wrong in an important way:
>
> - The true step count is **236**; 235 was a miscount.
> - The skip was **not** a possibility — it was permanent. `loadReference()` looked only in
>   `functions/node_modules`, but the only CI job that runs this suite (`Documentation checks`) installs
>   the ROOT package and never `functions/`. **The differential therefore never executed in CI.** The
>   numbers above were produced in a checkout where `functions/` happened to be installed; they were
>   real measurements, but they were not evidence of a CI protection.
>
> The remediation (`POST_MERGE_CI_REMEDIATION_REPORT.md`) resolves the root install first and adds
> `--require-differential`, which CI now passes, so a missing reference is a red build rather than a
> quiet line in a green log. The figures above were re-measured with the corrected resolution.

### 7.1 The suite was mutation-tested against the reader

To prove the suite is not vacuous, each protection was disabled in turn:

| Mutation | Caught by |
|---|---|
| reject everything | 20 positives fail |
| remove duplicate-key check | B1–B9 |
| remove top-level allowlist | B11, B26 |
| remove job/step schema allowlist | B24, B25, B27 |
| truncate `run:` bodies to 10 chars (added in remediation) | differential, value-by-value |

Each mutant was restored and the suite re-run green; the reader was checksummed before and after.

> **CORRECTION (post-merge, review F6).** This table previously contained the row
> "restore block-body-by-indentation → differential (`op4#9`), B35". That mutation belongs to the
> **superseded tokenizer**: `blockBody` appears nowhere in the merged reader, and `op4#9` does not occur
> in any run of the current corpus. The row was carried over from the pre-`yaml` design and could not be
> reproduced against the code it claimed to describe. It has been replaced with a mutation that is real
> and reproducible against the merged reader (verified during the post-merge remediation).

**Two of my own test expectations were wrong and were fixed, not worked around:** B34 asserted that
over-indenting a nested mapping is refused (it is legal YAML — the reference accepts it), and C15
asserted that an anchor must be refused (anchors are legal; the real property is that a disabled step
stays disabled *through* an alias, which is now what is tested). A test asserting a false positive is
worse than no test.

---

## 8. Repository protection — the finding that matters most

**`main` has no required-check protection.** Established from run history, not from documentation:

- `GET /repos/.../branches/main/protection` → **403** (no access to read it);
- `GET /repos/.../rulesets` → `[]` (no rulesets configured);
- CI run `47157045954` **failed** on commit `32ccda93`, and `32ccda93` is an **ancestor of `main`** — a
  red build reached `main`, which is not possible under required checks.

  > **CORRECTION (post-merge, review F6).** This bullet originally named commit `2098b7d`, which is the
  > subject of a *different* failing run, `47139530891`. Both commits produced a failed `CI` run and both
  > are ancestors of `main`, so the conclusion is unchanged — but the run id and commit were mismatched,
  > and a reader who checked `47157045954` against `2098b7d` would have found the error.

**Do not claim protection exists because a document describes it.** No settings were changed; this was
not authorised, and changing branch protection is an explicit out-of-scope action for this task.

### 8.1 What should be configured (for an owner with admin rights)

| Setting | Value | Why |
|---|---|---|
| Require a pull request before merging | on, ≥1 approval | prevents direct pushes reaching `main` |
| Require status checks to pass | see exact names below | a red build cannot merge |
| Require branches to be up to date | on | prevents testing a stale merge base |
| Do not allow force pushes | on | rewrite protection |
| Do not allow deletions | on | accidental-loss protection |
| Include administrators | on | an admin bypass makes the rest advisory |

Required checks, using the **job names** as they appear in the CI UI — these must match the workflow
files, and any rename silently drops the requirement:

`functions`, `functions-handlers`, `sos-dispatch`, `rules`, `auth-emulator`, `supply-chain`,
`documentation`, `secret-scan`, plus the Android workflow's `compile-and-test`.

**How to verify after configuring:** push a commit whose CI fails and confirm the merge button is
disabled; or `gh api repos/OWNER/REPO/branches/main/protection` should return `200` with the expected
`required_status_checks.contexts`.

---

## 9. Coverage integrity — re-measured, not inherited

| Measurement | Value |
|---|---|
| `lib/index.js` (pure core) | **5,379** of **13,175** lines = **40.8 %** |
| Everything else | **7,796** |
| Files | 55, all without a trailing newline (one counting convention) |
| Thresholds | 90 / 80 / 90 — **unchanged** |
| Exclusions | **0** |
| Callable suite | 681/681 at **98.47 / 90.49 / 98.12** |

Pure-core coverage is not whole-backend coverage; the pair is reported together so the 40.8 % of
`lib/index.js` cannot be read as an overall figure. The denominator was not manipulated.

---

## 10. Verification evidence

Run on this branch after every change, on this machine:

| Check | Result |
|---|---|
| all guards, selftest then live | 79 guards; every selftest green; live failures only the two documented sandbox limits |
| `check_workflow_structure` | 31 assertions green, 3 workflows parse |
| `check_ci_integrity` | **75 assertions, 0 failures** |
| `check_test_registration` | **28 cases** green (12b added for the mid-line comment) |
| `check_suite_counts` | pins match (112 / 89 / 5 / 700 / 19) |
| `check_guard_wiring` | 79 guards, all invoked, every selftest run |
| `check_repo_hygiene` | 685 tracked files, root clean |
| `check_audit_numbers`, `check_onboarding_docs`, `check_document_map` | green |
| C1 / C2 / C3 re-proofs | 4 / 4 / 3 problems, each restored |
| coverage | 681/681, 98.47 / 90.49 / 98.12, 0 exclusions |
| build freshness | refuses `src` newer than `lib` |

### 10.1 Limitations — stated, not hidden

- **`check_lint_report` fails locally**: it reads `app/build/reports/lint-results-debug.xml`, which
  requires a Gradle run. Not executed here; it runs in CI.
- **`report_dependencies` fails locally**: a stale `firebase-tools` dependency in this sandbox has no
  licence recorded (`fuzzy@0.1.3`). The lockfile was deliberately **not** modified to hide it.

  > **CORRECTION (post-merge, review F7).** "Environment artefact" is right; "pre-existing" — the word
  > used when this was first written — was misleading. Measured both ways in the remediation: at base
  > `1045442` *and* at the PR head, a **clean** `functions/` install passes with **238 components**. The
  > failure needs an extraneous local `firebase-tools` (present in no manifest) to appear at all, so it
  > is neither a property of the base commit nor of this PR. CI's `Supply chain` job passes.
- **No JVM, Android SDK, emulator or Firebase CLI** in this environment. Android builds, instrumented
  tests and emulator suites are **not executed here** and are not claimed.
- **CI log bodies are not readable** from here (egress); step *outcomes* are. No claim in this report
  depends on a log body.

---

## 11. Refund history — still BLOCKED

Unchanged by this work, and stated because it is a standing claim in `prd.json`:
`OUTBOUND_PAYOUTS_ENABLED = false` (`functions/src/index.ts:3953`), and the refund history is capped at
`MAX_REFUND_HISTORY = 500` (`:1661-1668`) with a throw. **Refund history is not implemented and must not
be reported as complete.**

---

## 12. What changed

| File | Change |
|---|---|
| `scripts/lib/workflow_structure.mjs` | reader replaced with `yaml` + node walk + schema allowlist; 620 → 373 lines |
| `scripts/check_ci_integrity.mjs` | **new** — 75-assertion adversarial suite |
| `scripts/check_workflow_structure.mjs` | selftest corrected: legal constructs are positives; `\|+` chomping fix; 31 assertions |
| `scripts/check_test_registration.mjs` | `shellCode()` strips trailing comments (C13); module entry guarded |
| `scripts/check_repo_hygiene.mjs` | `package.json` / `package-lock.json` in `KNOWN_ROOT` |
| `package.json`, `package-lock.json` | **new** — one dependency, `yaml@^2.9.1`, zero transitive |
| `.github/workflows/ci.yml` | `npm ci --ignore-scripts` in `documentation`; `check_ci_integrity` wired |
| `docs/qa/TEST_STRATEGY.md` | guard counts 79 / 61, measured |
| `audit/REVIEW_INDEX.md` | guard count 79 |
| `PR_178_INDEPENDENT_REVIEW.md` | §3.3 corrected; status banner added |

`prd.json` and `requirement_file.md` are **untouched** — byte-identical to `main`.

---

## 13. Definition of done

| # | Item | Status |
|---|---|---|
| 1 | Duplicate keys rejected | **done** — every level, with key and both lines |
| 2 | Trailing content never silently discarded | **done** — top-level allowlist; unknown key is a refusal |
| 3 | Parser independently validated | **done, but not in CI as originally claimed** — 236 steps + 132-case corpus vs `yaml`, 0 dangerous asymmetry; the differential was skipped on every CI run until the post-merge remediation (see `POST_MERGE_CI_REMEDIATION_REPORT.md`) |
| 4 | One consistent validation interface | **done** — three guards share `parseWorkflow`; no substring fallback |
| 5 | Disabled/misplaced gates detected | **done** — 17 gate attacks |
| 6 | Registration not bypassable | **done** — module entry guarded; audit driven directly |
| 7 | Branch-protection status accurately established | **done** — none exists; documented, not changed |
| 8 | Coverage correct and transparent | **done** — re-measured, 0 exclusions, thresholds unchanged |
| 9 | All available tests/guards pass | **done** — two sandbox-only exceptions stated |
| 10 | Original regressions detectable | **done** — C1/C2/C3 re-proved |
| 11 | Docs updated | **done** |
| 12 | Final PR commit green in CI | **done** — `dc60508`, 11/11 checks pass |
| 13 | No deployment or unauthorised settings change | **done** — neither occurred |

**CI evidence for `dc60508`** (run `47173374727` and `47173374987`):

`Backend build and tests`, `Backend handler tests (Firestore emulator)`, `SOS dispatch trigger
(emulator)`, `Firestore rules tests (emulator)`, `Auth emulator (OTP -> real UID)`, `Supply chain
(SBOM, licences, hygiene)`, `Documentation checks`, `Secret scan`, `Compile and unit tests`, `Release
build (R8 + shrink)`, `CodeRabbit` — **all pass**.

Two of those matter especially here: `Documentation checks` is where the new reader and the
adversarial suite run (so they pass on the pinned `yaml` install, not only on this sandbox), and
`Supply chain` passes in CI while failing locally — confirming the local failure is the sandbox's
stale `firebase-tools`, as stated in §10.1.

**No deployment occurred.** `deploy.yml` triggers on `push: branches: [main]` only, and this branch is
not `main`, so the workflow did not run for `dc60508`. The PR is open and unmerged; nothing was
deployed, and no skipped deploy is being reported as a success.
