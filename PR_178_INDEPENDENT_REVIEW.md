# INDEPENDENT REVIEW — PR #178

> **Status (updated).** §3.1 and §3.3 were acted on: the hand-written reader was replaced with
> `yaml@2.9.1` plus an Actions-schema allowlist, because measurement showed the two implementations
> fail in *disjoint* directions — the library rejects duplicate keys but accepts `runs_on`, while the
> hand-written reader was the reverse. §3.3 above carries a correction: its original mechanism claim
> was wrong. See `CI_INTEGRITY_HARDENING_REPORT.md`.


**Reviewer role:** independent. I did not write PR #178. I audited the pushed head, not the report.
**Reviewed head:** `cf0dea40758489a929fb21e217d377babbb014b3` — matches the reported head and GitHub's `headRefOid`.
**Base:** `origin/main` = `1045442`.
**Tree at review end:** clean, `git status --porcelain` empty, `functions/src/index.ts` = `8a58377c…`, `.github/workflows/ci.yml` = `f44c963f…` — byte-identical to before I started. Every mutation was restored and verified.

---

## 1. DECISION

# APPROVE WITH CONDITIONS

All three findings are genuinely fixed, and I could not bypass any of them. The PR is **safe to merge**
and I would merge it, but it should not be described as finished: the new YAML reader accepts
**duplicate mapping keys**, which GitHub Actions rejects outright. The condition is small and precise
(§3.1). It is not a reason to hold the PR, because the failure mode is *loud* — the whole workflow goes
red — rather than silent.

---

## 2. What holds up under attack

I tried to defeat each finding rather than confirm it. Results:

| Attack | Outcome |
|---|---|
| `if: false` on the callable step | **caught** — `runs ... but is disabled (\`if: false\`)` |
| `if: ${{ false }}` | **caught** — `is disabled` |
| `if:` as a literal block scalar (`\|` + `false`) | **caught** |
| `if:` key or value quoted 6 different ways | **caught** — all 9 quoting variants evaluate as disabled |
| whole step block commented out | **caught** — `CI never runs \`npm run test:callables\`` |
| command renamed | **caught** |
| step moved to `secret-scan` | **caught** — `runs in job \`secret-scan\`, not \`functions\`` |
| anchor `&liveStep` in the step | **caught** — `could not be read structurally — ci.yml:105: YAML anchors are not supported` |
| `continue-on-error: true` | **caught** |
| whole `functions` job on `if: false` | **caught** |
| rules pin commented out | **caught** by `check_suite_counts` |
| rules step on `if: false` | **caught** |
| both `check_test_registration` steps on `if: false` | **caught** by `check_guard_wiring` (2 errors) |
| guard selftest line commented out | **caught** — `has a --selftest but no workflow runs it` |

**No bypass found.** The `if:` evaluator is allowlist-based (`scripts/lib/workflow_structure.mjs:482-492`):
only absent/`true`/`always()`/`success()` count as running, everything else is refused — as *disabled*
for the false-like literals, as *conditional* otherwise. That shape has no bypass to find, because
anything not recognised fails closed.

### 2.1 My own differential comparison

I did not rely on the reported 231-step comparison. I re-ran it: **234 steps across 3 workflows, 0
mismatches** on `run`/`name`/`uses`/`if`/`continue-on-error`. (The count differs from the report's 231
because the PR itself adds steps.)

I then pushed further with a 144-case mutation fuzz against `yaml@2.9.1`. Where both parsers accepted a
document, **0 value differences**. The only divergent direction was cases where this reader accepts and
the reference refuses — 14 of them, all one root cause (§3.1).

---

## 3. FINDINGS

### 3.1 HIGH — duplicate mapping keys are accepted (fails closed at GitHub, so loud not silent)

`scripts/lib/workflow_structure.mjs:371-372` — the reader assigns `out[key] = …` with no
already-present check, so YAML duplicate keys silently take the **last** value. `yaml@2.9.1` rejects
these; so does GitHub Actions.

Four shapes accepted by the reader, rejected by the reference parser:

```
jobs:                    duplicate job key in one block      -> mine: ACCEPTED  ref: REFUSED "Map keys must be unique"
jobs: (twice)            duplicate top-level `jobs:`         -> mine: ACCEPTED  ref: REFUSED
- run: x                 duplicate `run:` on one step        -> mine: ACCEPTED  ref: REFUSED
  run: y
  if: false              duplicate `if:` on one step         -> mine: ACCEPTED  ref: REFUSED
  if: true
```

**Why this is HIGH and not CRITICAL.** GitHub rejects duplicate keys with *"Invalid workflow file … is
already defined"* and **the whole workflow is invalidated — nothing runs**
([1](https://github.com/1jehuang/jcode/issues/1191), [2](https://pastekit.dev/errors/yaml-duplicate-key)).
So such a commit cannot leave the pipeline quietly green: it goes loudly red. The reader's
last-value-wins can only produce a *wrong guard verdict* on a file that is already broken.

**Both directions exist, and one is worse than the other.** I confirmed:

| Duplicate resolved as | Guard verdict | Risk |
|---|---|---|
| `run: echo …` then `run: npm run test:callables` | **PASS** on a file GitHub rejects | the guard cannot be relied on as an independent check for this file |
| `run: npm run test:callables` then `run: echo …` | FAIL (`CI never runs`) | fails closed |
| `if: false` then `if: true` | **PASS** | same as row 1 |

**Why it matters at all given CI would be red:** this repository's `main` has **no required-check
protection**. I verified `2098b7d` is an ancestor of `main` and its CI run `47139530891` **failed**
(`gh run list`, `git merge-base --is-ancestor`). A red-workflow commit can therefore land on `main`.
Once there, `check_test_registration` would be reporting on a workflow that GitHub does not run — the
exact class of false assurance this whole round exists to eliminate, reintroduced at the parser layer.
It also violates the module's own stated contract (`:23-31`): *"anything outside it throws … Adding a
legitimate construct later means teaching this file about it"*. Duplicate keys are outside the
implemented grammar and are not refused.

**The guard's own selftest does not test it.** `check_workflow_structure.mjs` has 12 refusal cases and
none is a duplicate key, which is why this passed review-in-CI.

**The fix is four lines** and belongs in `parseMapping`: throw `WorkflowParseError` when a key is
already in `out`, with the line of the *second* occurrence. It is also worth adding a refusal case
beside the existing 12, and — because the two permissive spots are top-level — flushing any leftover
tokens at `:417` (`parseBlock(tokens[0].indent)`), which currently lets a second top-level `jobs:` block
at column 0 be parsed as if it were a continuation (§3.3).

### 3.2 MEDIUM — a documented registry field does not exist

`scripts/check_test_registration.mjs:62-64` documents ``ciJobContaining`` names a job that must NOT run
it … "moved to a job that never runs it" should be a red build``. The field is referenced **nowhere
else** — one occurrence in the whole file, never read in `auditWorkflow`.

I checked whether this hides a real gap: it does not. A gate present in the right job *and* duplicated
into a wrong job is accepted, which is correct — it still runs and fails the build. A gate present
*only* in the wrong job is caught with the specific message. So the behaviour is right and the comment
is stale; the risk is a future maintainer relying on a field that silently does nothing. Fix: delete
the sentence, or implement it.

### 3.3 LOW — a top-level mapping is silently discarded (corrected)

> **CORRECTION (this review's first version got this wrong).** It stated that `:418-420`
> (`"trailing content could not be read"`) was *unreachable at the top level*, and that this explained
> how a duplicated top-level `jobs:` block was accepted. Re-tested against the reader: the guard **is**
> reachable — a top-level *sequence* entry hits it and is refused. The real defect is narrower and in a
> different place: `parseWorkflow` returned `{ jobs: document.jobs }`, so every *other* top-level
> mapping key was consumed by the mapping loop and then **dropped from the returned structure**. A
> second `jobs:` block at column 0 was therefore swallowed without a diagnostic — an AST-projection
> bug, not a reachability one. The claim "the token is silently dropped" was right; the mechanism was
> not.

The failure was in the projection, not the grammar: whatever the top level held, only `document.jobs`
reached the caller, so no check could notice a discarded sibling. Combined with §3.1 that is how a
duplicated top-level `jobs:` block produced a valid-looking graph for a file GitHub refuses to run.

### 3.4 LOW — `ci.yml:606` inconsistency is cosmetic

`check_notification_vocabulary` is wired live-then-selftest while every other guard is
selftest-then-live. `check_guard_wiring` only asks that both are invoked, so this is style, not a hole.

### 3.5 Observation — `report_dependencies` fails in this sandbox only, not in CI

`fuzzy@0.1.3 — no licence recorded`. `firebase-tools` is **extraneous** here (`npm ls` says so; the
lockfile has **0** entries for `firebase-tools` or `fuzzy`) — residue from an earlier emulator attempt,
not a property of the PR. Proven by installing the lockfile faithfully in a scratch tree:
`npm ci` then `Supply-chain check passed … 238 production components`. CI's `Supply chain` job passes
on `cf0dea4`. **Not a defect in this PR**, and correctly disclosed in §6.4 of its report.

---

## 4. Finding-by-finding verdict

### C1 (was HIGH) — **FIXED**
The workflow is genuinely parsed. `scripts/lib/workflow_structure.mjs` is new; the three guards import
it (`check_test_registration.mjs:36`, `check_suite_counts.mjs:19`, `check_guard_wiring.mjs:27`). The
right job, an enabled job, an enabled and blocking step, and a whole-token command match are all
enforced. Comments are stripped per line before matching, so `# npm run test:callables` cannot satisfy
it (`check_test_registration.mjs` `invokes()`). Unsupported constructs fail the build with a line number
— verified across 12 refusals. The original PR #177 attack now fails with the intended diagnostic, not
merely a nonzero exit. The suite-count pins and the guard-wiring check are likewise structural; both
were bypassable before this PR and both now catch it — I reproduced both directions.

### C2 (was MEDIUM) — **FIXED**
`helperAudit()` exempts a *file*, not a prefix, and only when it is (a) not `*.test.mjs` and (b) imported
by a test. Five fixtures:

| Fixture | Result |
|---|---|
| `test/support/nested/deep/x.test.mjs` (3 levels) | **caught** — convention violation |
| `test/support/unused.mjs` (unimported) | **caught** — "no test file imports it" |
| `test/support/pricing.test.mjs` (registered test copied in) | **caught** — convention + duplicate basename |
| `test/deep2/y.test.mjs` (arbitrary new dir) | **caught** — "no npm script runs it" |
| real state, untouched | **passes**, exit 0 |

`fakeFirestore.mjs` needed no change and still passes. Regression risk to legitimate helpers: none
observed.

### C3 (was LOW) — **FIXED**
Reproduced with my own arithmetic, not the repo's module:

```
lib/index.js via split("\n").length   5379
lib/index.js via wc -l                5378   <- one short
rest of lib/**/*.js                   7796
total                                13175   = 5379 + 7796
entrypoint share                      40.8 %
files ending without trailing newline 55/55
```

`scripts/lib/compiled_lines.mjs` is the single definition and both the printer and the checker import it.
All five policed documents quote **5,379 of 13,175 (40.8 %)**; `--check-docs` passes and is wired into
the **build** job (`ci.yml:100-104`), not the documentation job, which is the correct placement — that
job never builds. `POST_PR177_GUARD_HARDENING_REPORT.md:21` and `:316` still contain the string `5,378`,
but as *quoted history* ("documents paired 5,378 with 13,175"); that is deliberate and correct, and the
regex does not match those (no second number follows).

Column order verified against Node's own header — `# file | line % | branch % | funcs %` — so
**98.47 line / 90.49 branch / 98.12 function** is right in every document I checked. `TEST_STRATEGY.md:80`
uses explicit column headers, so there is no ambiguity.

---

## 5. Existing protections — re-verified

| Check | Result |
|---|---|
| `npm test` | **700 pass, 0 fail** |
| `npm run test:callables` | **19 pass, 0 fail** |
| `npm run test:coverage` | **681 pass**, `98.47 / 90.49 / 98.12`, exit 0 |
| Thresholds | **90 / 80 / 90**; `test-coverage-exclude` occurrences: **0** |
| Guard suite | **76 pass, 1 fail** (`report_dependencies`, sandbox-only — §3.5) |
| Guard selftests | **60 pass, 0 fail** |

### 5.1 The three regressions still bite (each restored, run, reverted, rebuilt)

| Defect restored | Failures | Sample intended message |
|---|---|---|
| A — unordered `limit(500)` legacy guarantor scan | **4** (`# pass 15`) | `reuse is refused even when the reused records sit past the old 500-record cap` |
| B — `getSafetyMetrics`, no time bound | **4** (`# pass 15`) | `the query is bounded by a server-side time window, not an in-memory filter over the newest rows` |
| C — unordered `guarantor_submissions` read | **3** (`# pass 16`) | `the submissions read is ordered by submittedAt ascending on the server` |

After the last restore: `sha256(src/index.ts) = 8a58377c…`, built clean, freshness OK.

### 5.2 Build freshness — catches staleness, does not rebuild

My first attempt was an invalid setup (I aged `lib/` while `src/` was already older); I checked the
timestamps rather than recording a pass. With the correct direction — `src` newer than `lib` — the guard
refuses: `lib/pricing.js is older than src/pricing.ts … run npm run build`, exit 1. `lib` mtime is
unchanged by a failing run, so the guard does not rebuild. Restored.

### 5.3 Refund remains BLOCKED

`const OUTBOUND_PAYOUTS_ENABLED = false;` (`functions/src/index.ts:3953`); the refund-history cap is a
failing-closed `MAX_REFUND_HISTORY = 500` with a throw on overflow (`:1661-1668`). `check_payout_enablement`
passes: *"outbound payouts are fail-closed; nothing to enforce"*. Unchanged by this PR.

---

## 6. Scope and Git

| Check | Result |
|---|---|
| PR head | `cf0dea4` — matches the reported head and the pushed branch |
| State | OPEN, `mergeable: CLEAN`, base `main` |
| Required checks | **11/11 pass** on `cf0dea4` (CI `47166377954`, Android `47166378025`, both `pull_request`) |
| New gates actually executed in CI | `check_workflow_structure` ×2, `check_test_registration` ×2, `check_suite_counts` ×2, `check_guard_wiring` ×2, `Coverage figures in the documents match the tree` — all **success** |
| Production source, rules, indexes, `firebase.json`, `rules-test/` | **empty diff** vs `origin/main` |
| `prd.json`, `requirement_file.md` | **identical blob hashes** to `origin/main` (`e9e32993…`, `2296066a…`) |
| Deployment | **none.** No Deploy run exists for `cf0dea4`; the latest (`47158943327`, on `1045442`) has `Deploy: skipped`, `Install firebase-tools: skipped`, `Report that nothing was deployed: success` |

---

## 7. Not executed, and why

| Item | Reason |
|---|---|
| `check_lint_report.mjs` | needs a Gradle lint artefact; **no JVM** here |
| Emulator suites (handlers 89, SOS 5, rules 112) | need the Firebase CLI + JVM and download an emulator jar; executed in CI, all pass on `cf0dea4` |
| Android compile / unit / lint | no JDK or Android SDK |
| CI's *printed* percentages | `gh run view --log` is blocked by sandbox egress; I can verify CI **step outcomes**, not their log bodies. The percentages in §5 are from my own local runs. |
| Branch protection / required checks | `403 Resource not accessible by integration`; rulesets list is `[]`. I inferred the absence of required checks from `2098b7d` (§3.1) rather than reading a setting. |

---

## 8. Safe to merge?

**Yes.** All three findings are fixed and I could not bypass them. The remaining condition (§3.1) is a
hardening gap in a component that is stricter than the alternative it replaced and fails loudly rather
than silently. Merging improves the repository on every axis the review targeted.

Before merging, I would want the author to say whether they intend to fix §3.1 in this PR or accept it
as follow-up. My own view: the four-line duplicate-key refusal is cheap enough to belong in this PR,
since a reader that is now load-bearing should refuse everything YAML itself refuses.
