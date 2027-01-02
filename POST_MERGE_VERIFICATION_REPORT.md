# Post-Merge Verification Report — PR #175

**Repository:** `oloyaisaac/skills-exchange`
**Branch verified:** `main` at `2098b7d`
**Date:** 2026-11-24
**Mode:** verification only. Nothing merged, deployed, reset or pushed. No source, PRD, rule or workflow change made.

---

## 1. PR #175 merge confirmation

| Field | Value |
|---|---|
| Number | **#175** |
| State | **MERGED** |
| Merged by | `oloyaisaac` |
| Merged at | **2026-12-03T15:31:11Z** |
| Merge commit | **`2098b7df2fc0f3d4e0b670d23608a85c848a52d2`** |
| Target branch | `main` |
| Source branch | `arena/15535ed2-skills-exchange` |
| Original PR head | `b5787646fd1899318245d63f6a587edb86db41b6` |
| Merge style | **squash** — single parent `968601b` |
| Base at merge time | `968601b` (had not drifted) |

The merge is real and its content is complete. `git diff b578764 2098b7d` is **empty** — the merged tree is byte-identical to the PR head, so the squash lost nothing. The commit subject carries a doubled suffix (`... (#175) (#175)`), a cosmetic artefact of the squash title; it changes nothing.

### Intended changes present on `main`

All 12 files, verified by `git show --stat 2098b7d`:

| Change | Present |
|---|---|
| 19 new regression tests (3 files) | **Yes** — 6 + 7 + 6 |
| Firestore boundary fake (`functions/test/support/fakeFirestore.mjs`) | **Yes** — 364 lines |
| Index guard claim-rule selftest | **Yes** — `absentIndexClaims` + 11 cases |
| PRD updates (3 stale "8 indexes" corrected; KYC-004, SAFE-002 evidence) | **Yes** |
| Docs (`TEST_STRATEGY.md`, `DOCUMENT_MAP.md`, `AGENT_STATE.md`) | **Yes** |
| CI pin 681 → 700 | **Yes** |
| Both reports | **Yes** — `VERIFICATION_REPORT.md`, `REGRESSION_HARDENING_REPORT.md` |

`git diff 968601b 2098b7d -- functions/src/ firestore.rules firestore.indexes.json` is **empty**: no production code, rule or index change travelled with this merge.

---

## 2. CI results for the merge commit `2098b7d`

Three workflows ran. **CI is RED.**

| Workflow | Status | SHA | Executed? |
|---|---|---|---|
| **CI** | **failure** | `2098b7d` | yes — 8 jobs |
| **Android build** | success | `2098b7d` | yes |
| **Deploy** | success | `2098b7d` | yes, but **deployed nothing** |

### CI job breakdown (run 47139530891)

| Job | Status | Count / note |
|---|---|---|
| **Backend build and tests** | **failure** | steps 1–8 pass, **step 9 fails** |
| Backend handler tests (Firestore emulator) | success | **89 passed** (`# pass 89` asserted) |
| Firestore rules tests (emulator) | success | 112 executed |
| SOS dispatch trigger (emulator) | success | 5 |
| Auth emulator (OTP -> real UID) | success | 3 |
| Documentation checks | success | — |
| Secret scan | success | — |
| Supply chain (SBOM, licences, hygiene) | success | — |

The failing job's steps, from the API:

```
success  Run npm run build
success  Run npm test                              <- 700/700, pin worked
success  Repeat the unit suite three times         <- flake check passed
failure  Run npm run test:coverage                 <- ONLY failure
```

**Every test passed. The unit pin of 700 is correct. One step fails: coverage.**

### Android build (run 47139531049)

`Compile and unit tests` success; `Release build (R8 + shrink)` success. Both executed.

### Deploy (run 47139531468)

Both jobs report success, but the steps show why that is not a deployment:

```
success    Check the deploy credential is configured
skipped    Install firebase-tools
skipped    Prepare functions and secrets
skipped    Deploy
success    Report that nothing was deployed
```

**Nothing was deployed.** The workflow is green because it deliberately no-ops without `FIREBASE_SERVICE_ACCOUNT`. Rules and functions on any live project are unchanged.

---

## 3. Coverage results and threshold

**The threshold was not touched. `functions/package.json` is unchanged by this PR** (`git diff 968601b 2098b7d -- functions/package.json` is empty).

Exact configuration, in force today:

```
node --test --experimental-test-coverage \
  --test-coverage-include='lib/**/*.js' \
  --test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90 \
  test/*.test.mjs
```

Measured by me on both commits, locally:

| Commit | Line | Branch | Function | Exit |
|---|---|---|---|---|
| `968601b` (before merge) | **97.47%** | 89.29% | **97.51%** | **0** |
| `2098b7d` (merged) | **60.43%** | 87.06% | **69.43%** | **1** |

Reproduced on `main` at `2098b7d`: `# Error: 60.43% line coverage does not meet threshold of 90%` and `# Error: 69.43% function coverage does not meet threshold of 90%`.

### This is a genuine regression introduced by #175

`main` was **green** at `968601b` (CI run 47131034044, success) and is **red** at `2098b7d`. The cause is exactly as diagnosed before the merge, now confirmed *on main*:

- `lib/index.js` appears in the coverage report at **23.37%** line coverage and is **absent entirely** from the `968601b` report.
- `index.js` is a 5,000-line module. It entered the denominator **only because three new test files import it** to reach the real callables.
- At `968601b` no unit test loaded `index.js`, so the 90% floor was measured over the small pure cores — which is why the headline number was 97.47%.

### Answers to the specific coverage questions

- **Is `lib/index.js` still counted appropriately?** No — it is counted now, and that is the defect. It is not excluded anywhere.
- **Does the emulator job cover the relevant integration behaviour?** **Yes.** The handler job runs real Firestore and asserts `# pass 89`; it passed. The integration behaviour is covered. But that job measures no coverage, so its success does nothing for the failing gate.
- **Was any unrelated production source excluded?** **No.** No `--test-coverage-exclude` was added and no file was dropped. The threshold is intact at 90/80/90. **Nothing was concealed.**

The honest summary: **the 700-test suite passes; the coverage step fails.** Both facts are true and neither cancels the other.

---

## 4. Regression-test results (RULE 5)

All three groups run against the **real compiled callables** through the Firestore boundary fake — verified by reading the imports and call sites on merged `main`, not by trusting the report:

```
guarantorQueueUrgency.test.mjs:40       return lib.getPendingVerificationQueue.run(data, ADMIN);
guarantorReuseCompleteness.test.mjs:105 const result = await lib.submitGuarantorVerification.run(payload, {...});
```

**Reversion sensitivity re-proved on `main` at `2098b7d`** (defects reintroduced in a scratch worktree, then restored):

| Group | Tests | Pass on `main` | Fail when defect restored |
|---|---|---|---|
| Guarantor reuse (`.limit(500)` scan) | 6 | **6/6** | **5 fail** |
| Safety metrics (`.limit(500)` + in-memory window) | 7 | **7/7** | **4 fail** |
| KYC queue ordering (unordered + limit) | 6 | **6/6** | **3 fail** |
| **Total** | **19** | **19/19** | 12 of 19 |

Source restored byte-identical (sha256 `8a58377c…`); `git diff 2098b7d -- src/ test/` empty, so the probes left no trace.

All guards green on merged `main` except the known Gradle precondition (`check_lint_report` needs `gradlew :app:lintDebug`; no JVM in this environment). **58 selftests run, 0 failures.**

---

## 5. Refund-history test status

**Still BLOCKED, and still visible.**

`REGRESSION_HARDENING_REPORT.md:30` reads `### TASK 2 — Refund history completeness: BLOCKED`. The reason is unchanged and still true on `main`: `REFUNDS_ENABLED = false` short-circuits `refreshRefundStatus` before `applyRefundEffect` can run, so a test cannot fail when `.limit(20)` is restored.

No test was fabricated, no story was marked complete, and the gap was not quietly dropped to make the PR look finished. It remains the highest-value open item.

---

## 6. Git synchronization status

```
branch:      arena/15535ed2-skills-exchange
HEAD:        b5787646fd1899318245d63f6a587edb86db41b6
origin/main: 2098b7df2fc0f3d4e0b670d23608a85c848a52d2
local main:  c33b27bbd8e53e8a6c463b8096f098535e97d9af
working tree: clean (no tracked or untracked changes)
```

**`HEAD` vs `origin/main`: 1 ahead / 1 behind — but content-identical.** `git diff HEAD origin/main` is empty. The work branch carries the *unsquashed* commit `b578764`; `main` carries the squash `2098b7d`. Same tree, different SHA. This is the normal and expected state after a squash merge, not divergence.

**Local `main`: 0 ahead / 16 behind `origin/main`,** and a strict ancestor (`git merge-base --is-ancestor main origin/main` succeeds). It can be fast-forwarded with no risk of loss:

```
git fetch origin && git branch -f main origin/main
```

**Not run** — this is a ref update with no bearing on verification, and the assignment forbids modifying state without approval.

Nothing unpushed. The branch's one commit is already represented in `main` by content.

---

## 7. Remaining risks

1. **`main` is red.** This is the headline. A failing required check on the default branch blocks every downstream PR and trains people to ignore a red X. It should be fixed before anything else.
2. **The fix is a decision, not a patch.** Three options, each changing what a gate means:
   - exclude `lib/index.js` from *unit* coverage, on the grounds that the emulator job owns it and it was never in this floor's scope (smallest change; narrows a gate);
   - move the new tests into the emulator job, so unit coverage keeps measuring only pure cores (loses "runs anywhere");
   - rebaseline the floor to the new denominator with the number stated and justified (most honest about what changed; largest blast radius).

   I recommend **the first**, and I am not applying it without approval.
3. **My error caused this.** I reported the coverage run as passing before the merge. I had grepped for test counts and never checked the exit code. The tests did pass; the step did not. That is the reason a red build was merged.
4. **Nothing is deployed** — by design. Rules and functions on any project are stale relative to `main`.
5. **Refund path still has no regression test**, and is unmoving until `applyRefundEffect` is extracted or its read relocated. Currently inert behind `REFUNDS_ENABLED = false`; flipping that flag would expose an untested money path.
6. **Emulator and Android evidence is CI-only** — no JVM, no firebase CLI, no emulator locally. That evidence is genuine but I cannot reproduce it here.
7. **The doubled `(#175) (#175)`** in the merge subject is cosmetic; no action needed.

---

## 8. Recommended next task

**Restore `main` to green by fixing the coverage gate — one commit, one decision, no threshold change.**

1. Get approval on which of the three options to take (recommendation: exclude `lib/index.js` from the unit coverage include, keeping 90/80/90 untouched).
2. Make that single change; state in the commit message exactly what the floor now measures and why.
3. Verify locally that `npm run test:coverage` exits 0 **and** that `npm test` still reports 700.
4. Open a PR and require the full CI matrix green **before** merging — including the coverage step, which is what was missed this time.

Then, and only then, take up the refund gap as its own task.

**I have not started any of this. Awaiting approval.**
