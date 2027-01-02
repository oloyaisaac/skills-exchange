# REVIEWER 29 — Build, Release and Deployment

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** whether the thing that ships is the thing that was tested — signing, shrinking, versioning,
and the gate that decides what is allowed to reach production.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `.github/workflows/deploy.yml` | the gate between `main` and production |
| `.github/workflows/android.yml` | the release build, `release-build` job |
| `app/build.gradle.kts` | signing config, `isMinifyEnabled`, version resolution |
| `app/proguard-rules.pro` | 52 lines of keep rules |
| `version.properties` | the stated single source of version truth |

---

## 2. F-29.1 — the deploy gate asked an ancestry question it had no history to answer (MEDIUM)

`deploy.yml` refuses to deploy anything not reachable from `main`:

```yaml
- name: Refuse to deploy anything not reachable from main
  run: |
    git fetch --no-tags --depth=1 origin main
    target="${{ github.event.inputs.ref || github.sha }}"
    if ! git merge-base --is-ancestor "$target" FETCH_HEAD; then
      echo "::error::$target is not on main; refusing to deploy"
```

`merge-base --is-ancestor` answers from the commits it holds. **A depth-1 clone of `main` holds
exactly one commit — the tip.** So the check did not mean *"is this on main"*; it meant *"is this
main's tip"*, and every other commit that is on `main` was refused with `not on main`.

The manual-dispatch path is where this bites. Its own input description says
*"Ref to deploy (must be a commit already on main)"*, and the honest reading is: the gate cannot
accept any commit that description permits, unless it happens to be the tip. A release engineer
rolling back to the last good commit was told that commit was unreviewed — about the most-reviewed
commit in the repository.

**It fails closed**, which is exactly why it survived review: nothing was ever deployed by mistake,
so there was no incident to trace back to it.

### Evidence

Reproduced in a scratch repository before changing anything — three commits on `main`, clone
`--depth=1`, then the gate applied to the **first** commit:

```
old (2 commits back, on main) = d739503…
guard applied to the OLDER but on-main commit: REFUSED -- but d739503… is on main
guard applied to the tip:                      ACCEPTED (correct)
```

### The fix

```yaml
git fetch --no-tags --unshallow --filter=blob:none origin \
  +refs/heads/main:refs/remotes/origin/main \
  || git fetch --no-tags --filter=blob:none origin +refs/heads/main:refs/remotes/origin/main
```

**My first attempt at this fix was wrong, and the scratch repo caught it.** A plain
`git fetch origin main` into a depth-1 clone **stays shallow** — the history is still absent, so the
gate still refused everyone but the tip. The measurement:

```
shallow=true
after plain fetch   shallow=true   → REFUSED (object still absent)
after --unshallow   shallow=false  → ACCEPTED (correct)
```

That is a good argument for reproducing the pipeline locally rather than reasoning about it.

**The two failures are now distinct.** `git cat-file -e` runs first: *"commit X is not present after
fetching main; cannot verify it, refusing"* is a different message from *"X is not on main"*. They
need different fixes, and the old code reported both as the second one.

Verified after the fix: an older on-main commit deploys; a side-branch commit is still refused.

**`scripts/check_deploy_ref_gate.mjs`** (42nd guard) pins three properties: the fetch widens the
clone, no `--depth=1` without an unshallow, and the two failure modes stay separated. Proven against
the shipped file: restoring `HEAD`'s `deploy.yml` produces all three problems; the fix produces none.

That guard's first version **matched `merge-base --is-ancestor` inside the comment explaining this
fix** and reported the fix as the defect. Comment lines are excluded now, with a selftest for it.

---

## 3. What is well built — this is a careful pipeline

| Property | Implementation |
| --- | --- |
| Shrinking is on | `isMinifyEnabled = true`, `isShrinkResources = true` for release |
| Shrinking is **verified**, not assumed | `release-build` asserts the APK exists **and** `mapping.txt` is non-empty |
| Keep rules are reasoned | Room entities/DAOs, Firestore, `SerializedName`, coroutine internals, `kotlin.Metadata` |
| The classic R8 trap is absent | **zero** `toObject()` calls — every document is mapped by hand, so no reflective deserialisation to break |
| Signing secrets | a throwaway key generated in-job, `-validity 1`, never committed; the comment says plainly the APK "is a shrink-check artefact, not a release" |
| Version is one source of truth | `version.properties`, with `require(…)` on both values — a missing file is a build **error**, not a default |
| Version validation is correct | `versionCode > 0` and `versionName` matching `^\d+\.\d+\.\d+$` |
| Deploys cannot race | `concurrency: group: firebase-deploy`, `cancel-in-progress: false`, with a comment on why interleaving is dangerous |
| Deploy verify job | rules compile + their suite passes, storage rules check, functions build + tests — **before** anything deploys |

The keep-rules file is the thing that most often rots silently, and this one is minimal rather than
reflexive: it keeps what reflection actually touches and nothing more. The absence of `toObject()`
means the largest R8 risk surface does not exist here at all.

---

## 4. Recorded, not fixed

- **Nothing is published to a store.** There is no Play upload, no `bundleRelease`, no app-bundle
  step, no signed artefact retention. `release-build` exists to prove R8 and shrinking work, and it
  says so. **Shipped-to-Play is therefore an untested path** — no review has exercised it because no
  pipeline reaches it. This is the honest headline for this area: the release pipeline is rigorous
  up to the point where a human would take over, and that last step does not exist yet.
- **`VERSION_CODE=1`, `VERSION_NAME=1.0.0`** — no release has ever been cut, which is consistent with
  the above.
- **No rollback runbook.** The gate would now accept a rollback to an earlier `main` commit, which it
  previously could not; what is still missing is a document saying that is the procedure.
- **No baseline profile / startup benchmark** (also noted in R27). Release *performance* is
  unmeasured; only release *build* is gated.

---

## 5. Evidence block

| Claim | Evidence |
| --- | --- |
| Depth-1 clone holds only the tip | `git merge-base --is-ancestor` refused a real ancestor of `main` |
| It failed closed | refusal, never a wrong deploy |
| Plain fetch does not widen | `--is-shallow-repository` stayed `true` after it |
| `--unshallow` fixes it | same commit ACCEPTED afterwards |
| Off-main commits are still refused | side-branch commit → exit 1 |
| Shrinking is verified | `test -s app/build/outputs/mapping/release/mapping.txt` in `android.yml` |
| No reflective deserialisation | `grep 'toObject('` over `app/src/main` → nothing |
| The guard catches the shipped bug | restoring `HEAD`'s `deploy.yml` → 3 problems, exit 1 |

## 6. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Followed the pipeline instead of reading the report about it
- [x] Reproduced the defect in a scratch repo before changing anything
- [x] Recorded that my first fix did not work, and why
- [x] Kept the safe failure mode safe while making the guard usable
- [x] Distinguished "not allowed" from "cannot verify"
- [x] Said plainly that the store-upload path does not exist

**REPORT VERIFIED.** Reviewer 30 (Complete End-to-End Production Readiness) is next and has not begun.
