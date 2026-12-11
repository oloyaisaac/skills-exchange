# Coverage Repair Report — PR #175 post-merge regression

**Date:** 2026-11-24
**Branch:** `arena/15535ed2-skills-exchange` @ `b578764`
**Status:** **STOPPED — approved repair implemented, measured, and found INSUFFICIENT. Reverted. No change shipped.**

---

## 1. Outcome first

The approved repair (exclude `lib/index.js` from the unit coverage denominator) was implemented
exactly as specified, measured, and **does not restore a green build**:

```
with lib/index.js excluded:  EXIT CODE 1
  # Error: 85.99% line coverage does not meet threshold of 90%
  # Error: 87.43% function coverage does not meet threshold of 90%
```

Getting to 90% from there requires either **lowering a threshold** (forbidden), **excluding more
production files** (forbidden), or **adding tests to modules the PR did not touch** (out of scope).

Per instruction 2 — *"If the proposed exclusion cannot be implemented narrowly and safely, STOP and
explain why"* — I stopped and reverted. `functions/package.json` is byte-identical to committed
state; thresholds are untouched at 90/80/90.

**Do not ship this change believing it fixes the build. It does not.**

---

## 2. The original failure and its cause

| | |
|---|---|
| Failing step | `Run npm run test:coverage` (CI job "Backend build and tests", step 9) |
| Merge commit | `2098b7d` — CI run 47139530891, **failure** |
| Pre-merge commit | `968601b` — CI run 47131034044, **success** |
| Measured pre-merge | line **97.47%**, branch 89.29%, function **97.51%**, **exit 0** |
| Measured on `main` | line **60.43%**, branch 87.06%, function **69.43%**, **exit 1** |

`npm test` (700/700) **passed** in CI. Only the coverage step failed. The regression is real and was
introduced by PR #175.

### Cause

`package.json` configures `--test-coverage-include='lib/**/*.js'` with floors 90/80/90. Node adds a
file to the denominator **when it is loaded**. Before #175, no unit test loaded `lib/index.js`, so the
5,000-line entry point was never measured and the floor applied to the small pure cores only — hence
97.47%. The three new regression tests import `lib/index.js` to reach the real callables, which put it
in the denominator at 23.37% and dragged the total to 60.43%.

**Confirmed:** `lib/index.js` appears **0** times in the pre-#175 coverage report and is present at
23.37% after. Reproduced locally on a scratch worktree at `968601b`.

---

## 3. Exact configuration change (implemented, measured, reverted)

One flag added to one line of `functions/package.json`:

```diff
- "test:coverage": "node --test --experimental-test-coverage --test-coverage-include='lib/**/*.js' --test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90 test/*.test.mjs"
+ "test:coverage": "node --test --experimental-test-coverage --test-coverage-include='lib/**/*.js' --test-coverage-exclude='lib/index.js' --test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90 test/*.test.mjs"
```

Narrow: a single exact path, no glob, no wildcard. Thresholds identical. No other file excluded.

### Before / after

| Configuration | Line | Branch | Function | Exit |
|---|---|---|---|---|
| Committed (`main` as merged) | 60.43% | 87.06% | 69.43% | **1** |
| With `lib/index.js` excluded | **85.99%** | 88.42% | **87.43%** | **1** |

The exclusion removed `index.js` from the report (`0` rows) and recovered ~25 points — **but 85.99%
is still below 90, so the step still fails.** The threshold was never touched.

---

## 4. Why the exclusion is insufficient — the real finding

Excluding `index.js` from *measurement* does not remove the **modules it imports** from the
denominator. The file was both a measured file and a graph entry point. Removing it stops its own
lines being counted; it does not stop the ~40 modules it requires from being loaded and counted.

Measured directly:

```
ONLY the 3 new test files, --test-coverage-include='lib/**/*.js':
  → loads 43 modules  (accountDeletion, admin, appCheck, collectionReservation,
     confirmationSuccess, confirmationUpdate, guarantorReview, jobAlertDispatch,
     momoCollection, momoConfirmation, ... )
  → all files: 39.36% line, 67.34% branch, 14.66% function

momoCollection.test.mjs ALONE, same include:
  → contributes NOTHING to the report
```

### The second, larger defect this exposed

`--test-coverage-include='lib/**/*.js'` measures the **compiled CommonJS** output, but **49 of the
test files import `../src/*.ts` directly** and only 6 import `../lib/*.js`. Where a test imports the
TypeScript source, the `lib/*.js` copy is never loaded — so it is simply absent from the report. That
is why the pre-#175 report contained only 37 of 45 modules and still read 97.47%: **eight modules were
never measured at all, and their absence inflated the number.**

Files newly entering the denominator after #175, and their scores through the CJS path:

| Module | Line | Function | Has its own test? |
|---|---|---|---|
| `collectionReservation.js` | 26.00% | 0.00% | no test file |
| `confirmationSuccess.js` | 24.59% | 0.00% | no test file |
| `confirmationUpdate.js` | 41.94% | 0.00% | no test file |
| `guarantorReview.js` | 50.38% | 50.00% | yes — **34 tests, 100% coverage of its own** |
| `jobAlertDispatch.js` | 60.82% | 0.00% | yes |
| `momoCollection.js` | 30.67% | 0.00% | yes |
| `momoConfirmation.js` | 27.22% | 0.00% | yes |

`guarantorReview.js` proves the point: **100.00 / 100.00 / 100.00** when measured from its own test
file, **50.38% line / 0.00% function** when measured through the `require()` path. Its tests exist and
pass; they simply are not credited by a `lib/*.js` instrument.

**So the headline 97.47% was never a true figure** — it was computed over a denominator that excluded
eight modules. PR #175 did not "lower" coverage; it made the number honest.

---

## 5. Unchanged thresholds

```
--test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90
```

Byte-identical before and after my (reverted) change, and identical to committed `main`. **No threshold
was lowered.** `git diff -- functions/package.json` is empty.

---

## 6. Exact commands and exit codes (run on the current tree)

| Command | Exit | Result |
|---|---|---|
| `cd functions && npm run build` | 0 | clean |
| `npm test` | 0 | **700 tests, 700 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo** |
| `node --test test/guarantorReuseCompleteness.test.mjs` | 0 | pass 6 / fail 0 |
| `node --test test/safetyMetricsCompleteness.test.mjs` | 0 | pass 7 / fail 0 |
| `node --test test/guarantorQueueUrgency.test.mjs` | 0 | pass 6 / fail 0 |
| all `scripts/check_*.mjs --selftest` | 0 | **58 selftests, 0 failures** |
| all `scripts/check_*.mjs` (live) | 1 | only `check_lint_report` (needs `gradlew :app:lintDebug`; no JVM here — pre-existing) |
| `npm run test:coverage` **with** exclusion | **1** | 85.99% line / 87.43% function — **insufficient** |
| `npm run test:coverage` **as committed** | **1** | 60.43% line / 69.43% function |

With the exclusion in place, reversion sensitivity was **not** re-tested, because the change was
reverted before it could be proposed as final. The 19 regression tests are unmodified and still pass;
their reversion behaviour on this source was proved twice already (last on `main` at `2098b7d`:
5-of-6, 4-of-7, 3-of-6 fail when the defects are restored).

---

## 7. Emulator workflow evidence

Verified against the **exact merge commit `2098b7d`**, not the PR branch:

| Job | Status | Job id |
|---|---|---|
| Backend handler tests (Firestore emulator) | **success** | 144370869966 |
| Firestore rules tests (emulator) | success | 144370870251 |
| SOS dispatch trigger (emulator) | success | 144370870051 |
| Auth emulator (OTP → real UID) | success | 144370869964 |

The handler job genuinely executes integration tests — `firebase emulators:exec --only firestore`,
asserting `# pass 89` and `# fail 0` (both matched). **It does not measure coverage:** there is no
`--experimental-test-coverage` flag and no coverage claim anywhere in that job. So it covers the
callables but contributes **nothing** to the coverage gate — which is precisely why excluding
`index.js` from coverage does not transfer its honesty to another job.

---

## 8. Files excluded, and files still covered (as proposed)

**Excluded (proposed):** `lib/index.js` only — one exact path, the compiled backend entry point.

**Still covered:** the other **44** `lib/**/*.js` modules, unchanged: `accountDeletion, admin,
appCheck, collectionReservation, collectionStatusPush, compliance, confirmationSuccess,
confirmationUpdate, disputeRetention, doorstepPin, escrowRelease, feeLedger, guarantorIntake,
guarantorReview, guarantorRisk, jobAlertDispatch, materialAdvance, momoCollection, momoConfirmation,
momoDisbursement, otp, pii, places, pricing, providerRetry, ratingsCore, reconciliation,
reconciliationCase, refund, refundStatus, reports, retention, runtime, session, sessionRevocation,
sms, sosAbuse, sosDispatch, sosStatus, transcription, wallet, webhookAuth, workerDeductedQuote,
workerMsisdn`.

No wildcard, no directory exclusion, no production module beyond `index.js`.

---

## 9. Remaining limitations

1. **The repair does not work.** 85.99% vs a 90% floor. Reverted.
2. **The coverage metric is structurally unsound**, independently of #175. Measured files are the
   compiled `lib/*.js`, but 49 of 58 test files exercise `src/*.ts`. Modules tested only through
   source are silently absent; modules both loaded and tested are counted twice under one name with
   the un-credited execution winning. **The number is not comparable to a real coverage figure.**
3. **The 97.47% baseline was inflated** by at least eight unmeasured modules. Any rebaseline must use
   a freshly measured, honestly-scoped denominator, not 97.47%.
4. **No line-by-line coverage is claimed for the emulator tests.** They prove behaviour (89 handler
   tests, 112 rules, 5 SOS, 3 auth) and collect no coverage.
5. **Refund history remains BLOCKED** — `REGRESSION_HARDENING_REPORT.md:30`, unchanged. Not marked
   complete, no test fabricated.
6. **`check_lint_report`** cannot pass here (no JVM/Android SDK); pre-existing, unrelated.

---

## 10. Options for a correct repair (need your decision)

None of these lower a threshold or weaken a test.

- **A — Move the 3 new tests to the emulator job.** They already need a Firestore boundary and the
  emulator provides a real one. Removes the CJS/ESM collision entirely; unit coverage returns to its
  prior scope. Cost: the tests lose "runs anywhere" and become CI-only. **This is my recommendation** —
  it fixes the regression without touching the gate, and it is the only option that does not require
  deciding what the number means.
- **B — Make tests import `lib/*.js` consistently.** Repairs the metric at the root, but touches 49
  test files and would expose how many modules were never measured. Correct, large, and it will likely
  surface a genuinely low number.
- **C — Rebaseline the floor** to a freshly measured post-fix figure, documented. Most honest about
  what changed; largest blast radius, and needs a defensible number.

---

## 11. Git status

```
branch:      arena/15535ed2-skills-exchange
HEAD:        b5787646fd1899318245d63f6a587edb86db41b6
origin/main: 2098b7df2fc0f3d4e0b670d23608a85c848a52d2
local main:  c33b27b  (0 ahead / 16 behind origin/main; strict ancestor)

 M docs/DOCUMENT_MAP.md                  (pre-existing, preserved — indexes POST_MERGE_VERIFICATION_REPORT.md)
 M docs/DOCUMENT_MAP.md                  (this task: also indexes COVERAGE_REPAIR_REPORT.md)
?? POST_MERGE_VERIFICATION_REPORT.md     (pre-existing, preserved)
?? COVERAGE_REPAIR_REPORT.md             (this report)
```

**No code change is staged or present.** `functions/package.json` and `functions/src/` are clean.
Both pre-existing uncommitted items were preserved and not overwritten. Nothing committed, pushed,
merged, reset or deployed.
