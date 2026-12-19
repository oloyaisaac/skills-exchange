# Regression Test Hardening Report

**Branch:** `arena/15535ed2-skills-exchange`
**Base:** `968601b` (= `origin/main` at the time of the assignment)
**Date:** 2026-11-24
**Scope:** close the regression-testing gaps recorded in `VERIFICATION_REPORT.md` §8.

**Nothing was deployed, pushed, merged or reset. No story was reclassified.**

---

## 1. Completed tasks

| Task | Outcome |
|---|---|
| 1 — Guarantor query completeness | **Done.** 6 tests, real callable, 5 fail under the original defect |
| 2 — Refund history completeness | **Blocked** — the code path is unreachable by construction (see §2) |
| 3 — Safety metrics completeness | **Done.** 7 tests, real callable, 4 fail under the original defect |
| 4 — KYC guarantor queue query | **Done.** 6 tests, real callable, 3 fail under the original defect |
| 5 — Firestore index guard selftest | **Done.** 11 cases (4 positive, 4 negative, 2 diagnostic); 7 fail when the rule is neutered |
| 6 — Documentation accuracy | **Done.** 3 stale "8 indexes" claims corrected; suite pins updated 681 → 700 |
| 7 — Git state reconciliation | **Done.** Local `main` is 0 ahead / 15 behind — a clean ancestor, not a divergence |

19 new tests. Suite 681 → **700**, all passing.

---

## 2. Incomplete tasks and exact blockers

### TASK 2 — Refund history completeness: BLOCKED

A test could not be written honestly, because **no test can fail when this defect is reintroduced**.
Three facts, each verified:

1. **The path is unreachable.** `REFUNDS_ENABLED = false` is a hardcoded `const` at `src/index.ts:3955`.
   `refreshRefundStatus` returns at `:1582` before making any provider call, so
   `applyRefundEffect` — where the fixed query lives — is never entered. Only one caller exists
   (`:1635`), inside `refreshRefundStatus`. There is no input to any public callable that reaches it.
2. **It is not exported.** `applyRefundEffect` and `refreshRefundStatus` are module-private
   (`Object.keys(require('./lib/index.js'))` does not contain them).
3. **The source cannot be imported directly.** `src/index.ts` uses TypeScript parameter properties;
   Node's type-stripping refuses it: `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` — *"TypeScript parameter
   property is not supported in strip-only mode"*.

I wrote the test, then could not perform the mandated reversion step: restoring `.limit(20)` changes
nothing any test can observe, so the assertion could only duplicate the production query string. That
is the documentary test the assignment exists to replace, so **I deleted it rather than ship a test
that cannot fail.**

**What would unblock it** (needs a decision — none is a test-only change):
- extract `applyRefundEffect` into its own module (`refundEffect.ts`) and export it, as
  `refundStatus.ts` already is, then test it against the fake; **or**
- move the `previouslyRefunded` read into `refundStatus.ts`, which is importable today.

Also worth noting: with `REFUNDS_ENABLED = false` in production, the money-moving defect is currently
**inert** — which is a statement about reachability, not about correctness.

---

## 3. Source changes

| File | Change |
|---|---|
| `functions/test/support/fakeFirestore.mjs` | **New.** Firestore substitute at the `admin.firestore()` boundary; models `limit`-truncation, `in`/range filters, `orderBy`-then-limit, literal `_`, `getAll`, batch, transactions |
| `functions/test/guarantorReuseCompleteness.test.mjs` | **New.** 6 tests |
| `functions/test/safetyMetricsCompleteness.test.mjs` | **New.** 7 tests |
| `functions/test/guarantorQueueUrgency.test.mjs` | **New.** 6 tests |
| `scripts/check_firestore_indexes.mjs` | Claim rule extracted to exported `absentIndexClaims()`; 11 selftest cases added; live behaviour unchanged |
| `.github/workflows/ci.yml` | Pinned `# pass 681` → `# pass 700` |
| `docs/qa/TEST_STRATEGY.md` | 681 → 700, "55 files" → "58 files" |
| `prd.json` | 3 stale "8 indexes" claims corrected; regression evidence appended to KYC-004 and SAFE-002 |
| `docs/DOCUMENT_MAP.md` | `check_document_map` requires every report to be indexed; added the two reports |
| `AGENT_STATE.md` | Session entry |

**No production source was modified.** `functions/src/` is byte-identical to `968601b`; the only edits
there were temporary reversion probes, each restored and verified by sha256.

---

## 4. Test evidence

### New tests, individually

```
$ cd functions && node --test test/guarantorReuseCompleteness.test.mjs   → # pass 6  # fail 0
$ cd functions && node --test test/safetyMetricsCompleteness.test.mjs    → # pass 7  # fail 0
$ cd functions && node --test test/guarantorQueueUrgency.test.mjs        → # pass 6  # fail 0
```

### Whole backend suite

```
$ cd functions && npm run build && npm test
# tests 700
# pass 700
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

`npm run test:coverage` also reports 700/700, 0 skipped — the CI job runs the suite three times and
compares, so a flaky new test would show up there.

### Guards

```
58 selftests run            → 0 failures
check_story_status          → pass (201 stories, TASKS.md agrees row for row)
check_query_limits          → pass (90 list queries bounded, 1 listener)
check_firestore_indexes     → pass (9 needed, 9 declared, 9 present)
check_suite_counts          → pass (112 rules / 89 handlers / 5 SOS / 700 backend unit)
check_document_map          → pass
check_test_registration     → pass
check_test_imports          → pass
```

Two live checks do not pass, both pre-existing and neither caused by this work:

- **`check_lint_report`** — `app/build/reports/lint-results-debug.xml` not found. It requires
  `./gradlew :app:lintDebug`, which needs a JVM and the Android SDK; neither is installed here.
  It is red by design in this environment.
- **`check_document_map`** — passed only after this report was written; it fails until the report it
  lists exists.

### What could not run locally

`firebase` CLI and `java` are both **absent**, and `dl.google.com` (the emulator jar host) is
**unreachable** (`SSL_ERROR_SYSCALL`). Therefore:

- the Firestore-emulator suites (`handlers.emulator.mjs`, `sosDispatchTrigger.emulator.mjs`),
- the Firestore rules tests,
- the Android Gradle build and unit tests,

**were not run and are not claimed.** They run in GitHub Actions. I cannot supply CI evidence for
*these new files*, because that requires a push, which the assignment forbids without approval. The
new tests are designed to run locally without the emulator precisely so their evidence does not depend
on CI; the emulator suites still cover the same callables against real Firestore and are unchanged.

---

## 5. Reversion-test evidence

Each defect was taken from **git history**, not paraphrased from a comment, restored temporarily,
built, tested, and reverted with a sha256 check.

### TASK 1 — `db.collection("guarantors").limit(500).get()` (`f9b67a7^:3194`)

```
tests 6 / pass 1 / fail 5
not ok 1 - reuse is refused even when the reused records sit past the old 500-record cap
             expected: false, actual: true        ← the reused submission was ACCEPTED
not ok 2 - the query path reads every reused record, not a truncated prefix
not ok 3 - the guarantor reads carry no arbitrary collection-wide cap
ok     4 - a submission with no reuse is still accepted ...        (positive control, deliberately green)
not ok 5 - a legacy record with no fingerprint hash is still matched by its plaintext NIN
not ok 6 - the refusal names no identity number in its message
```

Restored → sha256 `8a58377c…` matched → 6/6 pass.

Test 1 failing with `actual: true` is the **production bug reproduced**: the reuse rule silently
stopped enforcing past 500 records and the submission was accepted.

### TASK 3 — `.limit(500)` with the window applied in memory (`f9b67a7^`)

```
tests 7 / pass 3 / fail 4
not ok 1 - the query is bounded by a server-side time window ...
not ok 2 - more than 500 incidents in the window are all counted (500 vs 620)
not ok 3 - unacknowledged incidents outside a newest-N window are still reported
ok     4 - incidents outside the requested window are excluded      (unaffected by the defect)
not ok 5 - exceeding the row cap is refused rather than answered from a partial read
ok     6 - a bad windowDays falls back to 30 days                   (pure fallback, unaffected)
ok     7 - a non-admin caller is refused before any read happens     (auth path, unaffected)
```

Restored → sha256 matched → 7/7 pass.

Tests 4, 6 and 7 staying green is correct: they cover behaviour the cap never touched. Only the
truncation-sensitive assertions fail, which is what distinguishes a real regression test from one that
fails for any reason.

### TASK 4 — unordered `guarantor_submissions` read

```
tests 6 / pass 3 / fail 3
not ok 1 - the oldest outstanding submission is returned even when newer ones crowd the queue
not ok 2 - the submissions read is ordered by submittedAt ascending on the server
not ok 3 - the most urgent submission is still found when it sits past a full page of newer rows
```

Restored → sha256 matched → 6/6 pass.

### TASK 5 — claim rule neutered in an isolated copy (`/tmp/isolated/`, repo untouched)

```
FAIL the 'not part of the project' claim is caught:      expected 1, got 0
FAIL the 'does not exist' claim is caught:               expected 1, got 0
FAIL the 'not declared' claim is caught:                 expected 1, got 0
FAIL the 'no composite index' claim is caught:           expected 1, got 0
FAIL every offending line is reported:                   expected 2, got 0
FAIL the report names the file:                          expected true, got false
FAIL the report states the real count:                   expected true, got false
check_firestore_indexes --selftest: 7 failed      (exit 1)
```

The four **negative** cases correctly still pass — they assert the rule does *not* fire, so neutering
it cannot break them. Repo copy: exit 0.

---

## 6. Git state

```
branch:                    arena/15535ed2-skills-exchange
HEAD:                      968601b3ed5d48f9739e6efc2103f7a5d2f5be8a
origin/main:               968601b3ed5d48f9739e6efc2103f7a5d2f5be8a
HEAD == origin/main:       YES
local main:                c33b27bbd8e53e8a6c463b8096f098535e97d9af
local main == origin/main: NO
git rev-list --left-right --count main...origin/main  →  0   15
commits on local main not on origin/main                 →  none
```

### The confusing statement, explained exactly

`HEAD == origin/main` and `local main != origin/main` are both true and do not conflict, because
**`HEAD` is not on `main`** — it is on the work branch `arena/15535ed2-skills-exchange`.

The work branch is level with `origin/main`. The *ref* `main` inside this clone is a separate pointer
that was last updated before 15 commits landed, so it is a **strict ancestor** of `origin/main`:
0 commits ahead, 15 behind, no divergence. The earlier report's wording — "local `main` is stale" —
was accurate but sat next to "HEAD equals origin/main" without saying they refer to different refs.
`git rev-parse main` is simply the wrong command for "what is the remote at".

**Nothing to reconcile, and nothing was reset.** If the local ref should be brought forward, the safe
command is a fast-forward of an ancestor:

```
git fetch origin && git branch -f main origin/main
```

`git branch -f` is safe here **only because local `main` is 0 commits ahead** — there is nothing to
lose. I have **not run it** and will not without approval.

### Working tree

Uncommitted, as expected — this assignment forbids commit/push without approval:

```
 M .github/workflows/ci.yml
 M AGENT_STATE.md
 M docs/DOCUMENT_MAP.md
 M docs/qa/TEST_STRATEGY.md
 M prd.json
 M scripts/check_firestore_indexes.mjs
?? VERIFICATION_REPORT.md
?? REGRESSION_HARDENING_REPORT.md
?? functions/test/guarantorQueueUrgency.test.mjs
?? functions/test/guarantorReuseCompleteness.test.mjs
?? functions/test/safetyMetricsCompleteness.test.mjs
?? functions/test/support/
```

Recent merge history is unchanged: `968601b` (#174) ← `3140526` (#173) ← `c172e5b` (#172) ←
`f9b67a7` (#171) ← `367ca46` (#169). 0 open PRs.

---

## 7. Remaining production-readiness risks

1. **Refund history has no regression test** (task 2 blocked). The defect is currently inert behind
   `REFUNDS_ENABLED = false`; if that flag is ever flipped for real, the truncated read returns with
   nothing to catch it. This is the highest-value remaining gap, and the fix is a small extraction.
2. **The tests exercise a fake, not Firestore.** The fake models the semantics the queries depend on,
   but a fake cannot prove Firestore's own behaviour (real index selection, real ordering under
   concurrent writes). The emulator suites remain the authority; these tests are a cheaper net that
   runs everywhere.
3. **`check_firestore_indexes` still cannot distinguish a quote from an assertion.** The claim rule
   now has tests, but a comment that *quotes* the old defect is still flagged. Accepted deliberate
   trade-off, documented in the function.
4. **Nothing is deployed**, and the hardened rules are not live on any project.
5. **Android and emulator evidence remains CI-only.** No JVM, no firebase CLI, no emulator in this
   environment — so the app build and the emulator suites are unverified *here*, by me, now.
6. **Two references to the index count were wrong in a way that mattered.** `check_suite_counts` was
   credited with pinning an index count it never pinned; the real guard is `check_firestore_indexes`.
   Corrected, but it shows documentation drifts faster than guards.
7. **`REFUNDS_ENABLED` / `OUTBOUND_PAYOUTS_ENABLED` are `const false`.** Payment features are
   deliberately disabled; the money paths are therefore largely unexercised end to end.

---

## 8. Stop

Seven tasks addressed, four completed with reversion proof, one honestly blocked, one documentation
fix, one reconciliation. Report written. **Not deployed, not pushed, not merged, no credentials
configured, application not marked production-ready.** Awaiting approval.
