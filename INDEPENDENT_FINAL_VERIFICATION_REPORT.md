# Independent Final Verification Report

**Repository:** `oloyaisaac/skills-exchange`
**Auditee claim under test:** "nothing left to do"
**Audit date:** 2026-11-24
**Audit mode:** read-only. No repository modification, no commit, no PR, no push, no deploy, no settings change.
**Revision:** 4 — Addendum A (§§14–19) adds nine neutralisations; Addendum B (§§20–23) verifies five figures previously taken on trust and corrects the guard count from 75 to 79; Addendum C (§§24–27) proves the test suite is load-bearing by mutation; Addendum D (§§28–31) establishes the emulator is un-runnable here, verifies the rules suite is denial-heavy, and finds 10 skipped tests concealed by the pinned counts; Addendum E (§§32–37) audits REMAINING_TASKS.md, splits Q10 into two task populations, and finds two stale status claims; Addendum F (§§38–41) explains the three historical CI failures and audits DECISIONS.md, whose own evidence standard outranks this report, covering nine neutralisations missed in pass 1, two open questions closed, and a correction to finding severity.

> **Storage note.** This file is deliberately **untracked and uncommitted**. It sits inside the workspace
> because the workspace root is the only path preserved between sessions; `/home/user/` and `/tmp` are not
> snapshotted, which is why two earlier copies of this report were lost. It is not part of the repository's
> source and must not be committed.

> **Verification basis.** Every claim below was re-derived from the *live remote*
> (`https://github.com/oloyaisaac/skills-exchange.git`) or from an isolated clone of that remote at
> `00cf672`. No prior report, local branch ref, or summary was treated as evidence. Where a prior report
> was checked against the tree, the tree won.

---

## 1. Scope, method, and what could not be established

### 1.1 Method

| Step | How it was done |
|---|---|
| Baseline | `git ls-remote` + fresh clone of the GitHub URL (never the local repo) |
| History | `git rev-list`, `git log --first-parent`, `git merge-base --is-ancestor`, tree comparison |
| PRs | `gh api .../pulls?state=all`, per-PR `reviews`, `merge_commit_sha`, `merged_at` |
| CI | `gh api .../actions/runs?head_sha=...`, `gh api .../actions/jobs/<id>` for per-step conclusions |
| Guards | Executed all 75 `scripts/check_*.mjs`; `--selftest` on all 60 that support it |
| Attacks | Mutated *copies* of workflows in `/tmp` fixtures, ran the real guards against them |
| Tests | `npm ci`, `npm run build`, `npm test`, `test:callables`, `test:coverage` in an isolated clone |

Fixtures lived in `/tmp` only and were deleted; the workspace was verified byte-identical to a clean `main`
checkout (§2.4).

### 1.2 Evidence classes used below

- **[EXEC]** — executed by me in this environment, output observed.
- **[CI]** — read from a GitHub Actions run/job record.
- **[SRC]** — read from the shipped source at `00cf672`.
- **[NOT-EXEC]** — cannot be executed here (no Android SDK, no Firebase project, no Gradle, no egress to Google APIs).

### 1.3 What I could NOT establish

- **No Android instrumentation, Gradle, or emulator run was performed by me.** The Android suite is **[CI]**
  only. `firestore.googleapis.com` returned HTTP 000 (blocked egress); no Firebase project is reachable. All
  emulator evidence is **[CI]**, not mine.
- **Branch protection settings:** `GET /branches/main/protection` → **403 "Resource not accessible by
  integration"**. Whether `main` is protected, and whether checks are *required*, is **unestablished**.
- **Secrets:** whether `FIREBASE_SERVICE_ACCOUNT` exists was inferred from the *effect* (the deploy step was
  skipped on every run), not by reading secrets.

---

## 2. Remote state, local state, and branch topology

### 2.1 Remote main

| Fact | Value |
|---|---|
| SHA | `00cf67208668d8481d1cc84e89a8a496009c06a7` |
| Tree | `b2e5f244cffdeb673df713b6d7154bff5a1f4d9e` |
| Author | `oloyaisaac <Isaacvendeta1@gmail.com>` |
| Committed | 2026-12-04T05:55:42Z |
| Subject | `docs(ci): record a local-ref verification mistake and re-verify against GitHub main (#182)` |

### 2.2 Finding P1-1 — `main` has only three commits and was rewritten (INFORMATIONAL, no content loss)

By far the most surprising discovery of this audit, and one no prior report mentions:

```
$ git rev-list --count origin/main
3
$ git log --oneline origin/main
00cf672 docs(ci): record a local-ref verification mistake and re-verify against GitHub main (#182)
651d5bf fix(deploy): the ancestry gate could be neutralised with echo (#181)
d97d3eb fix(ci): close review finding F8 and stop a printed command counting as a wired guard (#180)
$ git rev-list --max-parents=0 origin/main
d97d3eb...   # <- a ROOT commit
```

`d97d3eb` — the merge commit of PR **#180** — is the **root commit** of `main`. There is no history before it.
Consequences:

- Merge commits `c176fae` (PR #178) and `320801a` (PR #179) are **not ancestors of `main`**
  (`git merge-base --is-ancestor c176fae origin/main` → false; same for `320801a`).
- PR #180, #181, #182 merge commits *are* ancestors (`d97d3eb`, `651d5bf`, `00cf672` → true).

**I verified no content was lost.** For every one of the five PR heads, the number of files present in the
head but missing from `main` is **0**:

| PR | head | files missing from main |
|---|---|---|
| #178 | `c176fae` | 0 |
| #179 | `b33ba88` | 0 |
| #180 | `18957f5` | 0 |
| #181 | `a1a993d` | 0 |
| #182 | `2f695af` | 0 |

`git diff c176fae origin/main` touches 13 files, and all 13 are precisely the later intended changes
(`check_ci_integrity.mjs` gains `--require-differential`, `shell_commands.mjs` is added, the two new reports
are added, etc.). **So `main` is a legitimate state of the work — but its git history is not the history of
this project.** `git blame`, `git log -S`, and "when was this introduced" are all useless on `main`; every
commit predating 2026-12-04 is absent from the default branch.

This is a **finding worth recording** even though it did not break anything: it means the shipped branch has
lost its provenance, and any future bisect or archaeology on `main` starts from `d97d3eb`.

### 2.3 Local workspace vs remote

| Check | Result |
|---|---|
| Tree vs `origin/main` | **identical** (`b2e5f24…`); no content difference |
| Dirty / staged / untracked / stashed | **0 / 0 / 0 / 0** at audit start (see §2.4 for the post-continuation state) |
| `refs/heads/main` (local) | **stale at `651d5bf`** — one commit behind remote |
| Remote `arena/15535ed2-skills-exchange` | `2f695af` — different SHA, **identical tree**, not an ancestor (squash merge) |

**P1 verdict:** the local `main` ref is stale, which is a **local bookkeeping fact**, not a defect in the
shipped repo. This is exactly the trap that produced a false "the deploy fix is lost" conclusion earlier in
this project (see §10 of `POST_MERGE_CI_REMEDIATION_REPORT.md`); it is still armed for anyone who runs
`git rev-parse main` instead of `origin/main`.

### 2.4 Workspace fidelity check (added in rev 2)

After the sandbox was rebuilt between audit passes, `git status` in the workspace reported **319 entries**
(141 `M`, 177 `??`, 1 `D`) while `HEAD` sat at `3a40682` — the *branch base*, not `main`. That is alarming on
its face, so I proved what it was rather than assuming:

```
$ diff -rq --exclude=.git --exclude=node_modules --exclude=.arena \
        /tmp/cleanmain /home/user/skills-exchange
differing/missing entries: 0
```

**The workspace's working files are byte-identical to a clean checkout of `main`.** The 319 entries are
**git-index staleness** from the sandbox re-clone (the index still reflects `3a40682`), not content drift:
`.github/workflows/ci.yml` shows zero diff against `origin/main`, and the single `D` entry
(`MoMoCollectionApi.kt`) is a file that `main` also does not have.

This matters twice over: it confirms **I did not alter the repository**, and it is a *second instance of the
same failure mode* that §2.3 warns about — trusting `git status`/`git rev-parse` in this environment tells you
about the sandbox, not about the repo. Both times the tree was fine.

### 2.5 Branches, tags, releases

- **62 remote heads:** `main` + 52 `arena/*` + 9 `ci-*`/`ci-logs-*`.
- **All 62 have a tree byte-identical to `main`.** I checked every one: *"branches checked: 62 | trees
  differing from main: 0"*. So **no branch anywhere carries unmerged content.** Unfinished work is not
  hiding in a branch.
- **0 tags, 0 releases.**

That last point carries real weight: there is no tagged release, no version, and no artifact — so "shipped"
can only ever mean "merged to `main`", never "released".

---

## 3. Pull-request census and merge integrity

| State | Count |
|---|---|
| Total PRs | 182 |
| Merged | 181 |
| Open | **0** |
| Closed unmerged | **1** — #170 |
| Drafts | **0** |

### 3.1 The five PRs under review

| PR | Merged at | Merge commit | Head | Ancestor of main? |
|---|---|---|---|---|
| #178 | 2026-12-03T18:40:25Z | `c176fae` | `7090dbb` | **NO** (rewritten — see §2.2) |
| #179 | 2026-12-03T19:17:16Z | `320801a` | `b33ba88` | **NO** (rewritten) |
| #180 | 2026-12-03T19:55:03Z | `d97d3eb` | `18957f5` | YES |
| #181 | 2026-12-04T05:42:09Z | `651d5bf` | `a1a993d` | YES |
| #182 | 2026-12-04T05:55:42Z | `00cf672` | `2f695af` | YES |

All five merged; all five heads' file sets fully present on `main` (§2.2).

### 3.2 Finding P2-1 — all five PRs merged with zero human review (GOVERNANCE)

```
#178 reviews=0  requested_reviewers=0
#179 reviews=0  requested_reviewers=0
#180 reviews=0  requested_reviewers=0
#181 reviews=0  requested_reviewers=0
#182 reviews=0  requested_reviewers=0
```

Every PR was self-authored and self-merged. No review was requested and none occurred. Combined with the
**403 on branch protection**, I cannot show that `main` requires either a review or a green check. The
protections in this repository are therefore *advisory conventions enforced by scripts*, not *access
controls enforced by GitHub*. A guard that runs in CI can be bypassed by anyone who can push, and nothing in
the audit shows that pushing is restricted.

### 3.3 PR #170 — closed unmerged, but its fix IS in main (CLOSED in rev 2)

`fix(kyc): the queue's most urgent row could never be read`, head `3ffd68d`, closed
2026-12-03T14:28:03Z. Its head is **not** an ancestor of `main`. I therefore checked the code rather than
the graph, and the fix is present:

- `functions/src/index.ts:2433` — `.orderBy("submittedAt", "asc")`, with `.limit()` at 2434, on the
  `guarantor_submissions` query. The unordered-and-limited defect the PR describes is gone.
- `functions/src/index.ts:2419–2427` — the comment the PR was really about ("the index file was *not part of
  the project*") has been corrected to *"It IS part of the project, and it declares…"* and *"The composite
  index is now declared alongside the KYC one, so the two feeds are ordered."*
- `firestore.indexes.json` declares
  `{collectionGroup: "guarantor_submissions", fields: [status ASC, submittedAt ASC]}`.
- `check_firestore_indexes` → *"9 queries need a composite index, all covered; 9 declared, all needed"*.

**Conclusion: PR #170 is a duplicate that was superseded, not dropped work.** No action needed. (Rev 1 recorded
this as an open question.)

---

## 4. CI-integrity protections: 14 items, verified by attack

I did not accept the project's own selftests as evidence. For each item I either attacked a `/tmp` copy or
read the implementation.

| # | Claimed property | Verdict | Evidence |
|---|---|---|---|
| 1 | Differential executes in CI | **HOLDS** | CI runs `--require-differential`; 236 steps, 0 mismatches **[EXEC]** |
| 2 | Missing dependency fails when required | **HOLDS** | Broke all 4 `yaml` paths: `exit 1` with flag, `exit 0` + explicit SKIPPED without **[EXEC]** |
| 3 | Step counts reported | **HOLDS** | Guard says 236; independent count from workflows = 193+28+15 = **236** **[EXEC]** |
| 4 | Duplicate YAML keys rejected | **HOLDS** | string/int/bool/null dup, dup job id, dup top-level — all refused **[EXEC]** |
| 5 | Legitimate Actions YAML accepted | **HOLDS** | container (bare/full), single/multi service, reusable workflow, anchors, flow collections, `\|-`, `\|2`, `---`, expressions — all accepted **[EXEC]** |
| 6 | `container`/`services` valid vs malformed | **HOLDS** | valid accepted; missing `image`, unknown key, sequence `container`, bad credentials — all refused **[EXEC]** |
| 7 | No silent top-level discard | **HOLDS** | unknown top-level key refused; multi-document refused; merge keys refused; custom tags refused; `defaults`/`permissions`/`env`/`concurrency` correctly accepted **[EXEC]** |
| 8 | Registration guard detects missing/disabled gates | **HOLDS** | `if: false` on a job → `check_guard_wiring` FAILS; on a step → `check_suite_counts` + `check_test_registration` + `check_ci_integrity` FAIL **[EXEC]** |
| 9 | Suite-count guard | **HOLDS** | pins 112/89/5/700/19; changing `# pass 19`→`18` is caught **[EXEC]** |
| 10 | Wiring guards verify execution not text | **HOLDS (structural layer only — see §14)** | `echo`, `;`-split, `&&`-split, trailing comment, next-line, `printf`, removal — all blocked **[EXEC]** |
| 11 | Required-flag unbypassable | **HOLDS for text edits; FAILS for shell-level edits — §14** | 10 textual/structural mutations blocked **[EXEC]** |
| 12 | Deploy gate verifies real ancestry | **PARTIAL — worsened in §14** | `echo`/comment/removal/`printf` blocked; 5 further neutralisations pass **[EXEC]** |
| 13 | Test discovery immune to exempt dirs | **HOLDS** | test-shaped file in `test/support/` → FAIL; unimported helper → FAIL; clean control → pass **[EXEC]** |
| 14 | Build freshness / no silent skips reporting success | **HOLDS** | stale build refused; `grep -qx` on empty/zero-byte log exits 1; **0 `continue-on-error` in all three workflows** **[EXEC][SRC]** |

**10 of 14 hold outright** (items 10, 11 and 12 are qualified by Addendum A; rev 1 claimed 13 of 14, which
was too generous — see §14.5).

---

## 5. Defects found in my own protections

### 5.1 FINDING A (HIGH; raised from MEDIUM in rev 1) — the deploy gate can be detached, in five ways

The ancestry gate is the only thing between an arbitrary commit and `firebase deploy`. It is verified by
`check_deploy_ref_gate.mjs`, which parses commands rather than text and stops `echo`, comments, `printf` and
outright removal. It does **not** stop the gate being made unreachable or ineffective. Full set, each applied
to a `/tmp` copy of the shipped `deploy.yml`:

| # | Mutation | Guard verdict | Real effect |
|---|---|---|---|
| A1 | `if false; then <gate>; fi` | **OK** | gate never executes |
| A2 | `exit 0` as first line of the step | **OK** | nothing below runs |
| A3 | `… \|\| true` appended after `fi` | **OK** | refusal cannot stop the job |
| A4 | `exit 1` → `true` inside the refusal | **OK** | **prints the refusal, then deploys** |
| A5 | gate backgrounded with `&` / `wait \|\| true` | **OK** | result discarded |

A4 is the worst and is worth spelling out, because it produces a *convincing* log:

```bash
$ bash -c 'set -euo pipefail
target=deadbeef                      # NOT on main
if ! git merge-base --is-ancestor "$target" origin/main; then
  echo "::error::$target is not on main; refusing to deploy"
  true                               # <- mutated: was exit 1
fi
echo "DEPLOYING $target"'
::error::deadbeef is not on main; refusing to deploy
DEPLOYING deadbeef (gate refused but did not stop the job)
step exit: 0
```

The job goes green with an `::error::` annotation saying it refused. A human reading the log sees the refusal;
the deploy happened anyway.

**Blast radius is currently zero** — no deploy has ever run (§6.2). This is a latent defect that becomes live
the moment a credential is added.

### 5.2 FINDING B (HIGH; raised from MEDIUM) — one `|| true` defuses every count pin in CI

I mutated the callables gate to:

```yaml
grep -qx "# pass 19" "/tmp/callables.log" || true
```

That is the entire change. Behaviour, proved by executing the step block with a stubbed `npm`:

```
PASS | real block, correct count 19   exit=0
PASS | real block, WRONG count 18     exit=1   <- the pin works
PASS | mutant `|| true`, WRONG 18     exit=0   <- the pin is defused
```

All four structural guards pass on the mutant: `check_suite_counts`, `check_test_registration`,
`check_guard_wiring`, `check_ci_integrity`. CI would report green having run 18 of 19 tests.

This generalises to **all 15 pinned `grep -qx` counts** in `ci.yml` (`# pass 700`, `19`, `89`, `112`, `5`, `3`,
`# tests 122`, `5`, `3`, and eight `# fail 0`). I confirmed the 700/19/89 pins are each separately defusable
and each invisible to `check_suite_counts`, which reads them by regex and never checks that the pin can fail.

`set +e` earlier in a step, or wrapping the verification lines in `if false; then … fi`, do the same.

### 5.3 FINDING C (MEDIUM) — `TASKS.md` claims a Firebase deployment that never happened

`TASKS.md:574`:

> `| AUDIT-A-SOS | ... | ✅ Completed (backend code+unit+full suite verified, Firebase deployment 2026-10-22) |`

Three independent facts contradict it:

- `TASKS.md:705` (same file): *"Nothing in this programme has been deployed or exercised on a device"*.
- `docs/ops/MATCHING_READINESS.md:30`: *"## 2. Deployed: nothing"*.
- **Every deploy run in the repository's history has `Deploy: skipped`** — I sampled the oldest recorded run
  (`46824840638`) and the five most recent; all skipped (§6.2).

`check_matching_readiness_claims.mjs` is the guard written for exactly this class of sentence, but it reads
**only** `docs/ops/MATCHING_READINESS.md`. `TASKS.md` is read by `check_audit_numbers` and `check_story_status`,
neither of which looks at deploy claims. So the false claim sits in a guarded repository and no guard sees it.

### 5.4 FINDING D (LOW) — history rewritten; provenance lost

See §2.2. No content lost; `git log` on `main` is 3 commits and `d97d3eb` is a root.

### 5.5 FINDING E (LOW) — no review, no verifiable protection

See §3.2. Zero reviews on 5/5 PRs; protection endpoint 403.

---

## 6. Workflow runs on the latest main: what actually executed

`main` @ `00cf672`, three runs, all `completed / success`:

| Workflow | Run ID | Conclusion |
|---|---|---|
| CI | `47277446126` | success |
| Android build | `47277446047` | success |
| Deploy | `47277446035` | success |

### 6.1 CI `47277446126` — genuinely green

| Job | Conclusion | Steps |
|---|---|---|
| Auth emulator (OTP → real UID) | success | 10 |
| Backend build and tests | success | 16 |
| Supply chain (SBOM, licences, hygiene) | success | 14 |
| Firestore rules tests (emulator) | success | 13 |
| Backend handler tests (Firestore emulator) | success | 13 |
| Documentation checks | success | 142 |
| Secret scan | success | 7 |
| SOS dispatch trigger (emulator) | success | 13 |

The only skipped steps in the entire run are four `if: failure()` log publishers. **No `continue-on-error`
exists in any workflow.** Nothing was allowed to fail.

Critically, the suites cannot pass vacuously: the steps pin exact counts with `grep -qx` — `# pass 700`
(ci.yml:76), `# pass 19` (ci.yml:110), `# pass 89` (ci.yml:173), plus `# fail 0`. A run that produced no
output fails the step (verified: `grep -qx` on an empty and on a zero-byte log both exit 1).

**Caveat introduced by §5.2:** those pins are tripwires *as written*, and unverifiable *as guarded*. They
would catch an honest regression; they would not catch a defused pin. Both statements are true and the
distinction is the whole of Finding B.

### 6.2 Deploy `47277446035` — **green, and nothing was deployed**

| # | Step | Conclusion |
|---|---|---|
| 4 | Refuse to deploy anything not reachable from main | **success** |
| 5 | Check the deploy credential is configured | success |
| 6 | Install firebase-tools | **skipped** |
| 7 | Prepare functions and secrets | **skipped** |
| 8 | **Deploy** | **skipped** |
| 9 | Report that nothing was deployed | success |
| 10 | Note the configuration gap in the job summary | success |
| 11 | Publish deploy diagnostics on failure | skipped |

The job is `success` because the workflow is written to *report the gap honestly* rather than fail: the
credential step emits `present=false` and a `::warning::FIREBASE_SERVICE_ACCOUNT is not set, so nothing was
deployed. The rules in this repository are NOT currently live.`

**I checked every recorded deploy run, not just this one.** Oldest recorded (`46824840638`) and the five most
recent: `Deploy -> skipped` in **all** of them. All 100 recorded deploy runs concluded `success`. Therefore:

> **A green Deploy check in this repository has never meant "deployed". It has always meant "correctly
> refused to deploy".** Reading the check as a deployment is a misreading — and §5.3 shows that misreading
> has already happened in `TASKS.md`.

### 6.3 Android `47277446047` — green, and NOT a production-signed artifact

Jobs `Compile and unit tests` and `Release build (R8 + shrink)` both succeeded. But the release job
**generates a throwaway keystore**:

```
-storepass ci-throwaway -keypass ci-throwaway \
-dname "CN=CI Release Check, OU=CI, O=Skills Exchange, L=Kampala, C=UG"
```

This proves the R8/shrink pipeline produces an APK and a mapping file. It does **not** produce a
Play-signable artifact, and the committed `signingConfigs.release` only applies a keystore *if one exists*
(`if (keystoreFile.exists())`). No `.jks`/`.keystore` is in the repo (correct). So **Android release signing
is blocked on a key nobody has provisioned** — see §9.

---

## 7. Reproduction of the reported results

Executed in an isolated clone of `https://github.com/...` at exactly `00cf672`, `npm ci` at root and in
`functions/`, then `npm run build` (tsc, exit 0).

| Reported figure | Reproduced | Status |
|---|---|---|
| 95 assertions, 0 failures | `check_ci_integrity: OK — 95 assertions, 0 failures` | **[EXEC] MATCH** |
| 236 steps, 0 mismatches | `236 steps cross-checked over 3 workflows, 0 mismatches` | **[EXEC] MATCH** |
| 700 unit tests | `# tests 700 / # pass 700 / # fail 0` | **[EXEC] MATCH** |
| 19 callables | `# tests 19 / # pass 19 / # fail 0` | **[EXEC] MATCH** |
| 681 coverage tests | `# tests 681 / # pass 681 / # fail 0` | **[EXEC] MATCH** |
| Coverage 98.47 / 90.49 / 98.12 | `all files \| 98.47 \| 90.49 \| 98.12` | **[EXEC] MATCH** |
| Suite pins 112/89/5/700/19 | all five match | **[EXEC] MATCH** |
| 75 guard scripts | 75 files; **74 pass, 1 fails** | **[EXEC]** |
| 60 selftests | **60/60 pass** | **[EXEC] MATCH** |

The one failing guard is `check_lint_report.mjs`, and it fails for the documented reason:

> `Lint report not found at app/build/reports/lint-results-debug.xml. Run ./gradlew :app:lintDebug first`

That is correct behaviour (it refuses to trust a build to have produced a report) — but it means **that guard
has not been exercised here**, and its `--selftest` passing does not mean the real lint report was ever read.

**Dependency integrity of the differential itself (checked in rev 2):** `yaml ^2.9.1` is a declared root
dependency with a committed `package-lock.json`; the `documentation` job that runs the gate does
`npm ci --ignore-scripts` (ci.yml:410) *before* `check_ci_integrity --require-differential` (ci.yml:449), and
a root `npm run guard` script exists so a developer gets the same result locally. The differential is
properly provisioned rather than incidentally available.

**Not executed by me, and never claimed to be:** Firestore rules emulator suite (112), backend handler
emulator suite (89), SOS dispatch emulator suite (5), auth emulator flow, Android unit tests, Android release
build, Gradle lint. All are **[CI]** or **[NOT-EXEC]**.

---

## 8. Ground truth on the test corpus (why the green numbers are trustworthy)

A green count proves nothing if it can be inflated. Three independent things stop that here, all verified:

1. **Exact-count pins, not just `# fail 0`.** `grep -qx "# pass 89"`, `"# pass 700"`, `"# pass 19"`. Delete
   tests and the step fails (§6.1).
2. **Registration guard.** I planted `functions/test/support/fakeTest.test.mjs` — a real `node:test` file
   sitting in the helper directory. Result: **exit 1**, with
   *"matches the test-file convention (\*.test.mjs) but sits in a helper directory — nothing runs it"*.
   I then planted an unimported helper `orphanHelper.mjs` → **exit 1**,
   *"no test file imports it — an unused helper is where an unrun test hides"*. Clean control → exit 0.
3. **Suite-count guard.** Changing the CI pin from `# pass 19` to `# pass 18` is caught by
   `check_suite_counts`, so the pin *value* is policed.

So the 700/19/681 numbers are **load-bearing against honest regressions**: they cannot be reached by deleting
tests, by hiding a test in an exempt directory, or by editing the expected count. What they are **not**
protected against is the pin being made non-failing (§5.2) — a different attack, and the reason Finding B
matters.

---

## 9. Product-area classification (21 areas)

Legend: **IV** = implemented & verified; **INV** = implemented but not verified here; **PI** = partially
implemented; **NI** = not implemented; **BED** = blocked by external dependency; **NA** = not applicable.

| # | Area | Status | Evidence |
|---|---|---|---|
| 1 | Auth / Google sign-in | **INV** | `FirebaseService.kt:1002,1058,1076` credential flows; auth emulator job ran **[CI]**. Sign-in never exercised on a device. |
| 2 | Phone OTP | **PI** | OTP path + `sms.ts` transport present. **AT-004's "NOT covered" is stale**: the `Auth emulator (OTP -> real UID)` job mints a server-side token and proves it resolves to a real UID, pinned at 7 tests / 7 pass / 0 fail. That is the server half of phone -> OTP -> session. The app-UI half on a device is not run (GAP-019), and there is still no live SMS provider call (GAP-021), which is why this stays `PI`. |
| 3 | Firebase config / rules | **IV** | `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`; rules suite pinned at **112** and green **[CI]**; index guard *"9 declared, all needed"* **[EXEC]**. Not *deployed* (§6.2). |
| 4 | Registration | **PI** | REG-001/REG-004 `UNVERIFIED`; code exists; no end-to-end run. |
| 5 | KYC | **PI** | Two-vocabulary defect has a dedicated guard; `storage.rules:40` restricts `/users/{uid}/kyc/**` to owner/admin; **SEC-003 `VERIFICATION_PENDING`**. The #170 ordering fix *is* present (§3.3). |
| 6 | Jobs | **IV** | Core handlers, 89 handler tests green **[CI]**, 700 unit green **[EXEC]**. |
| 7 | Matching | **IV** | `matching/*` modules, dedicated guard, readiness doc honest ("nothing deployed"). |
| 8 | Quotes | **IV** | Quote modules + tests; money-representation guard green. |
| 9 | Chat | **INV** | Module present; retention/deletion touch it; thin coverage; no live run. |
| 10 | Arrival PIN | **IV** | `doorstepPin.ts` + 9 tests inside the 700 run **[EXEC]**; `check_doorstep_pin_atomic` green. |
| 11 | Reviews | **INV** | `guarantorReview.ts` + tests; review queue guarded; no production traffic. |
| 12 | Payments / collection | **INV** | `momoCollection.ts` (34 tests), `momoConfirmation.ts` (34), real `axios.post` **[SRC]**; never called against a live MTN endpoint. |
| 13 | Escrow / payout | **INV** | `releaseEscrowToWorker` (114 lines, 4 persistence ops), `requestWalletCashout` (177 lines, 5), `payoutCore` (13 tests), `escrowRelease` (15 tests). **REM-026/028/031 still `IN_PROGRESS`**, note *"settlement is not proven"*. |
| 14 | Refunds / history | **PI** | `refundEscrow` (168 lines, 2 persistence ops), `refund.ts`, `refundStatus.ts` (3 + 9 tests). `AGENT_STATE.md`: **"refund still BLOCKED"**. |
| 15 | Payment-provider integration | **BED** | Real HTTP client + HMAC webhook design **[SRC]**; no credentials, no reachable endpoint, no live call. |
| 16 | Admin | **INV** | 55 `isAdmin` references in `firestore.rules`; admin callables + tests; **ADMIN-001 `UNVERIFIED`** (separate web dashboard is a spec, not code). |
| 17 | Data protection | **IV** | `retention.ts`, `accountDeletion.ts`, `pii.ts`, `disputeRetention.ts`; `check_no_pii_logs`, `check_privacy_processors`, `check_dispute_retention` green **[EXEC]**. |
| 18 | Android signing / release | **BED** | R8/shrink real and **green [CI]**, but signed with a throwaway `ci-throwaway` key; `signingConfigs.release` applies only `if (keystoreFile.exists())`; no key in repo. **No Play-signable artifact exists.** REM-007 `IN_PROGRESS`. |
| 19 | Backup / recovery | **PI** | `check_backup_policy.mjs` exists (runbook reference valid); runbook says **"Rollback drill — not run"** and *"a targeted restore … has no runbook yet"*. |
| 20 | Monitoring | **INV** | **This row was `NI` and is now stale.** Crashlytics *is* a dependency (`app/build.gradle.kts:12,282`; `libs.versions.toml` BOM, gradle plugin 3.0.6), and `util/CrashReporting.kt` is the only class permitted to call the SDK, with `SafeThrowable` severing cause chains. Non-fatals are recorded at the three money-moving callables and pinned by `check_money_path_reporting.mjs`. Still not live: no named approver for the data flow (`D-2026-11-24-34`), no report ever received in a console, and no ANR/performance collection. REM-059 `IN_PROGRESS` for those reasons, not for absence of code. |
| 21 | Production deploy config | **PI** | `deploy.yml` correct and self-reporting, gate present (§5.1 caveat), `workflow_dispatch` enabled; **no credential** ⇒ has never deployed. REM-009 `IN_PROGRESS`. |

**Read this table with §5.3 and §6.2 in mind.** "Green" here means *verified by test and by guard*, and never
*live*. Four areas (5, 13, 14, 21) carry `IN_PROGRESS`/`VERIFICATION_PENDING` markers whose own notes say the
proof is incomplete — those notes are accurate.

---

## 10. Documentation integrity

**Largely accurate.** `AGENT_STATE.md` and `MATCHING_READINESS.md` are unusually disciplined.
`AGENT_STATE.md` even states the limits of its own coverage gate:

> *"`index.js` alone **23.37** · emulator **not collected** · whole codebase **67.06/89.51/76.62** … `index.js`
> is 5,379 of 13,175 compiled lines (**40.8 %**), so the gate's number is a statement about the pure cores,
> never about the backend."*

That is the opposite of the failure mode I was looking for. The 98.47% figure is **not** a whole-backend
number and the document says so unprompted. Documentation guards all green **[EXEC]**:
`check_comment_paths` (*"every path cited in a source comment exists"*), `check_onboarding_docs`,
`check_repo_hygiene`, `check_story_status`, `check_audit_numbers`, `check_comment_nesting`.

**Four defects:**

1. **`TASKS.md:574` claims a Firebase deployment (§5.3).** Material — the one sentence in the repo that
   asserts something §6.2 disproves.
2. **`AGENT_STATE.md` and `CHANGELOG.md` stop before the work under audit (added in rev 2).** The newest entry
   in each is `2026-12-03 [R16]`. **Neither records the F1–F8 remediation, the four guard-bypass closures, or
   PRs #179–#182.** These are the project's two narrative records, and the last five PRs — the ones this
   audit exists to verify — have no entry in either. `POST_MERGE_CI_REMEDIATION_REPORT.md` covers them, but
   it is a standalone artefact, not the history.
3. **`prd.json` status lags the code.** 201 stories: **157 DONE, 26 IN_PROGRESS, 9 VERIFICATION_PENDING,
   9 UNVERIFIED** — 44 not done. But the code has *outrun* several: `releaseEscrowToWorker` (114 lines),
   `refundEscrow` (168), `requestWalletCashout` (177) are real implementations with 40+ focused tests, yet
   REM-026/027/028/029/030/031 remain `IN_PROGRESS`. The status is **pessimistic, not inflated** — the
   opposite of a false-completion problem — but `prd.json` cannot be used as a progress metric in either
   direction.
4. **`CHANGELOG.md` cites none of the five merge SHAs** (0 occurrences of
   `00cf672`/`651d5bf`/`d97d3eb`/`320801a`/`c176fae`).

**No false "deployed", "shipped", "production-ready" claims** were found outside `TASKS.md:574`.

---

## 11. Answers to the eleven questions

**Q1. Is the repository in the state you last reported?**
Substantially yes, with one correction. `main` = `00cf672`, tree `b2e5f24…`, all five PRs merged, 0 open PRs,
0 drafts, workspace byte-identical to `main` (§2.4). **Correction:** `main` is a **3-commit history whose root
is `d97d3eb`**; PRs #178/#179 are not in it. Content is complete (0 files missing from any PR head) but
provenance is not (§2.2). No prior report mentioned this.

**Q2. Is the working tree clean and is anything uncommitted or unpushed?**
Clean. At audit start: 0 dirty, 0 staged, 0 untracked, 0 stashes, tree identical to `origin/main`. After the
sandbox rebuild, `git status` showed 319 entries — **proved to be index staleness, not content**
(`diff -rq` against a clean `main` checkout: 0 differences, §2.4). Local `refs/heads/main` is **stale at
`651d5bf`**.

**Q3. Are the five PRs genuinely merged and their content present?**
Yes. 181/182 merged, 0 open, 1 closed-unmerged (#170). All five merge commits exist and all five heads' files
are fully present on `main` (§2.2, §3.1). **#170's fix is also in `main`** despite the PR being closed (§3.3).

**Q4. Do the CI-integrity protections actually work — not just their selftests?**
**10 of 14 hold outright; 3 more hold only against text-level edits.** Proved by attacking them (§4). The
deploy ancestry gate **parses correctly but can be detached five ways** (§5.1) — worst of all `exit 1 → true`,
which prints the refusal and deploys. A single `|| true` defuses every count pin in CI and all four structural
guards stay green (§5.2). These are real, reproducible holes, not selftest artefacts.

**Q5. Do the reported figures reproduce on the current source?**
**Yes, all of them, exactly** — 95 assertions/0 failures, 236 steps/0 mismatches, 700/700, 19/19, 681 @
98.47/90.49/98.12, 112/89/5/700/19 pins, 60/60 selftests. Executed by me in an isolated clone (§7). The only
non-reproducing item is `check_lint_report`, which correctly refuses for lack of a Gradle report.

**Q6. Was anything actually deployed?**
**No — nothing has ever been deployed.** The `Deploy` step is `skipped` in every deploy run recorded,
including the oldest (`46824840638`) and the latest (`47277446035`). All 100 deploy runs concluded `success`
because the workflow refuses and reports honestly. Green Deploy means *"correctly refused"*, never
*"deployed"* (§6.2).

**Q7. Is the Android release real?**
Half of it. R8 + shrink produces an APK and a mapping file **[CI]**, but it is signed with a **throwaway
`ci-throwaway` keystore**, and the real `signingConfigs.release` applies only if a keystore file exists — none
does, none is committed. **No Play-signable artifact exists** (§6.3, area 18).

**Q8. Are the test counts trustworthy, or can they be gamed?**
Against honest regressions, yes: exact-count pins, a registration guard that catches both a test hidden in a
helper directory and an unimported helper, and a suite-count guard that polices the pin *values* (§8). Against
a deliberate defusing, **no** — one `|| true` disables a pin and no guard notices (§5.2). Both halves are
stated so a reader is not misled in either direction.

**Q9. Is the documentation honest?**
Overwhelmingly yes — `AGENT_STATE.md` volunteers that its 98.47% coverage describes only the pure cores
(40.8% of compiled lines), and `MATCHING_READINESS.md` says *"Deployed: nothing"*. **But**: `TASKS.md:574`
claims a deployment that never happened (§5.3); `AGENT_STATE.md`/`CHANGELOG.md` have **no entry for the last
five PRs** (§10.2); `prd.json` understates progress; `CHANGELOG.md` cites no merge SHA.

**Q10. What is genuinely left to do?**
Not nothing. By the repo's own records: 44 of 201 `prd.json` stories are not DONE; area 20 (**monitoring**) is
**not implemented** — Crashlytics is not even a dependency; area 18 (**Android signing**) is blocked on a
keystore; areas 1/9/11/12/13/16 are implemented but have never met a real provider, device or user; area 19
(**backup/recovery**) has *"Rollback drill — not run"* and no targeted-restore runbook; area 15 and area 21's
credential are **blocked on external provisioning**. On top of that: **two classes of guard neutralisation**
(Findings A and B), **one false deployment claim** (Finding C), and **two narrative records that stop before
the work being verified** (§10.2).

**Q11. Final classification.**

### **C — corrections required.**

Not **A** (verified complete for scope): the claim of completeness is false on the repo's own books — 44
stories not DONE, monitoring absent, no signed artifact, no deploy, a documented `IN_PROGRESS` refund, and
escrow settlement "not proven".

Not **B** (CI complete, product remains) *alone*: that is closer to the truth about the *product*, but it
understates the CI side. The CI integrity system is **not** complete: Findings A and B are reproducible holes
in the mechanism this programme exists to build, and both are the same root cause — *"the text is present"*
standing in for *"the code takes effect"* — which this programme has already closed four times. Calling CI
"complete" would repeat the mistake.

Not **D** (inconclusive): the evidence is abundant and reproducible; the only unestablishable item is branch
protection (403), which does not move the verdict.

**Why C:** the engineering is substantially real — 700/19/681 tests reproduce exactly, most protections hold
under attack, 60/60 selftests pass, documentation is unusually honest about its own limits. But concrete,
reproducible corrections are outstanding: **(A)** the deploy gate can be detached five ways, one of which
prints a refusal and deploys anyway; **(B)** a single `|| true` defuses every count pin while four guards stay
green; **(C)** `TASKS.md:574` asserts a deployment that never happened; **(D)** the two narrative records have
no entry for the last five PRs. Each is small and each is fixable. None of them justifies "nothing left to do."

---

## 12. What I recommend, in priority order

*Not implemented — this audit is read-only.*

1. **Close Findings A and B with one mechanism, not two patches.** Every guard today reads text; **none of the
   75 executes a gate** (§14.3). Add a *behavioural* check that runs the gate's shell block against two
   fixtures — a correct log (must exit 0) and a deficient log (must exit non-zero) — so a pin that cannot fail
   is caught by observation rather than by pattern. I proved this works: a 40-line harness distinguishes
   `18 vs 19` and detects the `|| true` mutant (§15). Pair it with a structural rule rejecting `exit`,
   `||`, `&&` and `;` before a guard command.
2. **Fix `TASKS.md:574`** — replace the deployment claim, then widen `deployClaims()` to `TASKS.md`,
   `REMAINING_TASKS.md`, `AGENT_STATE.md`.
3. **Add entries to `AGENT_STATE.md` and `CHANGELOG.md` for PRs #179–#182** (§10.2). The records currently
   stop before the work under audit.
4. **Reconcile `prd.json`** — six money stories are `IN_PROGRESS` while their code is 114–177 lines with 40+
   tests. Either promote them or record precisely what proof is missing.
5. **Decide about `main`'s history:** the root commit is `d97d3eb`. If history matters, restore it; if not,
   say so in `DECISIONS.md` so no future reader trusts `git log`.
6. **Provision the two blocked externals:** a release keystore (area 18) and `FIREBASE_SERVICE_ACCOUNT`
   (area 21). Until then "deploy" is a plan, and the first real deploy will exercise Finding A's gate for the
   first time.
7. **Record that `AGENT_STATE.md` is right about coverage:** 98.47% describes 40.8% of compiled lines. Any
   external report quoting it as a backend number is wrong.

---

## 13. Statement of independence

- I did not modify the repository. At audit start: 0 dirty, 0 staged, 0 stashes, tree identical to
  `origin/main`. After the sandbox rebuild, `git status` reported 319 entries; I proved by whole-tree
  `diff -rq` against a clean `main` checkout that the working files are **byte-identical to `main`** and the
  entries are index staleness (§2.4). I deliberately did **not** run `git reset` or `git add` to "fix" it,
  because that would have modified repository metadata to make a report look tidier.
- I created no commit, PR, tag, release or branch; changed no workflow, secret, permission or setting.
- All destructive work was done on copies in `/tmp`, all deleted afterwards.
- This report is untracked and uncommitted; it is not part of the repository's source.

**Bottom line:** the CI-integrity work is real and partly load-bearing — I attacked the protections, most
held, and every headline number reproduced exactly on the shipped tree. But "nothing left to do" is false:
44 stories are open, monitoring is absent, no artifact is signed, nothing has ever been deployed, the deploy
gate can be detached five ways, a single `|| true` defuses every count pin, and the project's two narrative
records stop before the work this audit verifies. **Classification: C — corrections required.**

---
---

# Addendum A — second pass (rev 2)

Everything in this addendum was found *after* the rev 1 verdict, while deliberately trying to break my own
findings. It **raises** severity for A and B and **closed** one open question (§3.3 was rev 1's Q). The
verdict is unchanged at **C**, but for stronger reasons.

---

## 14. The generalisable defect: 75 guards, 0 execute a gate

This is the most important structural observation in the audit.

```
guards that execute something (spawn/exec): 0
guards that only read/parse text:           10
guards that do neither (own-tree logic):    65
total: 75
```

Only two guards spawn a process at all, and both use it to *list files*:
`check_repo_hygiene.mjs` → `git ls-files -z`; `check_room_schema_export.mjs` → `git ls-files app/schemas`.
**Not one guard executes a gate command to see what it does.** Every guarantee in this repository is a
statement about *text that was read*, never about *code that ran*.

That single fact explains the entire family of defects below. It also explains why the selftests all pass: a
text reader tested with text cannot discover that text is the wrong thing to read.

### 14.1 What the guards parse

| Guard | YAML structure | Shell parser | Executes the gate |
|---|---|---|---|
| `check_guard_wiring` | yes | **yes** | no |
| `check_deploy_ref_gate` | no | **yes** | no |
| `check_suite_counts` | yes | no | no |
| `check_test_registration` | yes | no | no |
| `check_ci_integrity` | yes | no | no |

The two "parsed" guards are strictly better than the text ones — they correctly reject `echo`, comments and
`printf` — but neither models *reachability* or *effectiveness*.

### 14.2 The gap, stated exactly

| Mutation | Caught? |
|---|---|
| `if: false` on the gate step/job | **Yes** — `check_suite_counts`, `check_test_registration`, `check_ci_integrity`, `check_guard_wiring` |
| `# echo` / `printf` / comment / removal | **Yes** — parsed guards |
| `grep … \|\| true` | **No** — all four pass |
| `set +e` before the gate | **No** — all four pass |
| `if false; then <gate-lines>; fi` | **No** — all four pass |
| `exit 0` before the gate | **No** — all four pass |
| `exit 1 → true` in a refusal | **No** — all four pass |

The guards model *presence and structure*. The attacks that work are all about *reachability and effect*.

### 14.3 Why this is not a repeat of an already-fixed bug

The programme has closed this root cause four times (directions 1, 1b, 2; deploy gate) and each fix replaced
text matching with **parsing**. That was the right move, and it raised the bar substantially — which is why 10
of the 14 properties now hold. But parsing answers "what commands are written here?", not "would they do
anything?". The five neutralisations that survive all live in that space.

---

## 15. Proof that a behavioural check closes it

I wrote a 40-line harness (`/tmp/behav`, deleted after use) that **executes** a step's run-block with `npm`
stubbed, then observes the exit code:

```js
const stubbed = block.replace(/npm run test:callables 2>&1/g, "cat " + LOG);
const r = spawnSync("bash", ["-c", stubbed], { encoding: "utf8" });
return r.status;
```

Results:

```
PASS | real block, correct count 19   exit=0 (expected 0)
PASS | real block, WRONG count 18     exit=1 (expected 1)
PASS | mutant `|| true`, WRONG 18     exit=0 (expected 0)
```

The harness distinguishes *precisely* what all 75 guards cannot: the real pin fails on 18, the defused pin
does not. Concretely, the missing protection is a test of the form

> *"with a log showing 18 passes, this step must exit non-zero."*

No amount of YAML or shell parsing can supply that answer. This is the recommended remedy (§12.1) and it is
small.

---

## 16. Finding severity revision

| Finding | rev 1 | rev 2 | Why |
|---|---|---|---|
| Deploy gate neutralisable | MEDIUM | **HIGH** | 5 distinct mutations, incl. `exit 1 → true` which *prints the refusal and deploys*. Live the day a credential exists. |
| Count pins defusable | MEDIUM (as `exit 0`) | **HIGH** | One trailing `|| true`; **15 pins** affected; all four structural guards stay green; CI reports success having run fewer tests. |
| `TASKS.md` false deploy claim | MEDIUM | MEDIUM | Unchanged. |
| History rewritten | LOW | LOW | Unchanged. |
| No review / 403 protection | LOW | LOW | Unchanged. |
| **`AGENT_STATE.md`/`CHANGELOG.md` stop before PRs #179–#182** | — | **LOW (new)** | Two narrative records have no entry for the five PRs under audit. |

**Net effect on §4:** the honest count is **10 of 14 hold outright**, not 13 — items 10, 11 and 12 hold against
text edits and structural removal but not against shell-level neutralisation.

---

## 17. Open questions from rev 1 — disposition

| Question | Status |
|---|---|
| PR #170 (closed unmerged) — did its fix land? | **CLOSED — landed** (§3.3). Code, comment, index and guard all agree. |
| `prd.json` vs code drift — real or stale metadata? | **CLOSED — stale in the safe direction.** Six money stories are `IN_PROGRESS` with 114–177 line implementations and 40+ tests (§9 area 13/14). `prd.json` understates. |
| Was `yaml` provisioned for CI, or incidentally present? | **CLOSED — provisioned.** Declared dep + committed lockfile + `npm ci --ignore-scripts` at ci.yml:410 before the gate at :449; `npm run guard` for local parity. |
| Doc link integrity | **CLOSED — clean.** `check_comment_paths` → *"every path cited in a source comment exists"*. |
| `check_backup_policy.mjs` referenced by the runbook — dangling? | **CLOSED — exists**, 2,842 bytes. No dangling reference. |

One new observation, recorded rather than raised: `check_ci_integrity`'s 17 gate attacks (C1–C15b) test
`if: false`, `${{ false }}`, `0`, `continue-on-error`, commenting, renaming, deletion, job removal, movement
and aliases — a genuinely thorough list. **None of them tests a pin made non-failing by shell syntax**, which
is why the suite reports 95 assertions green while §5.2 is wide open. The attack list is good and its blind
spot is structural, not careless.

---

## 18. What I did *not* do, and why

- **I did not fix any of the above.** Audit-only, as instructed.
- **I did not reset the workspace index** to clear the 319 stale entries (§2.4). It would have made the repo
  look cleaner, but it would have been a repository modification to satisfy appearances.
- **I did not install the behavioural harness into the repo**, even though I proved it works. Writing it into
  `scripts/` would have been a source change.
- **I did not re-run emulator or Android suites.** Not executable here; all such evidence is marked **[CI]**.

## 19. Change log for this revision

- Added §2.4 (workspace fidelity, proved by whole-tree diff).
- Added §3.3 and §17 (PR #170 closed as superseded; four other questions closed).
- Added §14–16 (structural root cause; behavioural proof; severity revisions).
- Amended §4 (10 of 14, not 13), §8 (pin trustworthiness stated in both directions), §10.2 (missing
  narrative entries), §11 Q2/Q4/Q8/Q9/Q10, §12 (recommendations 1 and 3), §13.
- Verdict unchanged: **C — corrections required.**

---

# Addendum B — third pass (rev 3): closing the figures I had taken on trust

This pass verified five reported figures I had previously accepted without independent check, and replaced
one `[CI]` claim with indirect-but-strong evidence. **It also corrects an error in my own report.**

---

## 20. Correction: there are 79 guards, not 75

Rev 1 and rev 2 both said "75 guard scripts". That was **my undercount**. The correct figure is **79**, and
the repository's own documentation is right:

```
$ node scripts/check_guard_wiring.mjs
check_guard_wiring: OK (79 guard scripts, all invoked by a workflow; ...)
```

The four I missed are gates whose names do not start with `check_`, which `check_guard_wiring` admits by
*demonstrated behaviour* rather than by name — a script qualifies if it can exit non-zero:

| Script | Counted as a guard | Why |
|---|---|---|
| `report_coverage_transparency.mjs` | yes | contains `process.exit(1)` |
| `report_dependencies.mjs` | yes | supply-chain gate; fails the build on GPL/AGPL/SSPL or a missing licence |
| `report_match_test_evidence.mjs` | yes | acceptance-criteria gate |
| `secret_scan.mjs` | yes | wired into `ci.yml:657` and `:667` |

`check_guard_wiring`'s source explains this deliberately: an earlier version matched `/^check_.*\.mjs$/ ||
secret_scan.mjs`, and *"deleting its `ci.yml` line left this guard green — the gate could have been removed
from CI silently, which is the exact failure mode this file exists to prevent."* So the guard was hardened
for precisely the blind spot I fell into. **My error, not theirs — and it is the same class of mistake the
project had already fixed.**

Corrected result, running all 79:

```
total: 79 | pass: 78 | fail: 1
failing: check_lint_report.mjs
```

Two guards failed on the first run (`check_build_freshness`, `report_coverage_transparency`) because
`functions/` was not installed or built. After `npm --prefix functions ci` + `npm run build`, **both pass**.
The sole remaining failure is `check_lint_report`, which correctly demands a Gradle XML that cannot exist
without `./gradlew :app:lintDebug`. **78/79, one documented environment limit, zero defects.**

---

## 21. The four figures I had not checked

| Figure previously accepted | Verified this pass | Method |
|---|---|---|
| **238 production components** | **238** | `report_dependencies.mjs` → *"functions (cloud functions, gated): 238 components — MIT 177, Apache-2.0 35, BSD-3-Clause 12, ISC 11, 0BSD 1, BSD-2-Clause 1"*; licences sum to 238 **[EXEC]** |
| **45/62/25/0/0 mutation corpus** | **exact match** | `45 accepted by both, 62 refused by both, 25 refused only by this reader (stricter), 0 accepted only here (must be 0), 0 value differences (must be 0)` **[EXEC]** |
| **35 reader-selftest assertions** | **35** | `check_workflow_structure --selftest: OK (35 assertions: … anchors, flow collections, indentation indicators …, 10 if: conditions and 5 continue-on-error values evaluated, and 3 workflows parse)` **[EXEC]** |
| **5379 / 13175 lines (40.8%)** | **5379 / 13175** | `report_coverage_transparency` states it; **I counted independently** by walking `functions/lib/*.js`: total **13175**, `index.js` **5379** **[EXEC]** |

The licence breakdown summing to exactly 238 is worth noting: an independent total (177+35+12+11+1+1) agreeing
with the headline count is a check that a rounded or stale number would fail.

---

## 22. Emulator suites: `[CI]` upgraded to `[CI-corroborated]`

Rev 1 and rev 2 marked the emulator suites `[CI]` without ever reading a log line. I tried to fix that
properly and could not:

```
gh api .../actions/jobs/144854537489/logs   -> redirect to productionresultssa4.blob.core.windows.net
curl https://productionresultssa4.blob.core.windows.net/  -> HTTP 000
curl https://results-receiver.actions.githubusercontent.com/ -> HTTP 000
```

The log hosts are outside the egress allowlist. **I could not read the test output, and I will not claim I did.**

What I *can* establish is that the suites did real work, by step duration — a check that does not need the
log text and that a SKIPPED or vacuous suite cannot fake:

| Job | Suite step duration | Tests pinned |
|---|---|---|
| Firestore rules tests (emulator) | **27s** | 112 |
| Backend handler tests (emulator) | **50s** | 89 |
| SOS dispatch trigger (emulator) | job 43s | 5 |
| Auth emulator (OTP → real UID) | job 24s | 3 |
| — for comparison, a genuinely trivial step — | | |
| `Static Storage-rules check` | **0s** | n/a |
| `Run actions/setup-java@v4` | **0s** | n/a |

Emulator boot plus 112 rules assertions in 27s, and 89 handler tests in 50s, is consistent with real
execution and inconsistent with a vacuous pass. Combined with the exact-count `grep -qx` pins (a suite that
printed nothing would fail the step), the evidence is strong — but it is **corroboration, not direct
observation**. Recorded as `[CI-corroborated]` rather than `[EXEC]`.

One oddity, recorded and not raised: `setup-java` took 0s in both emulator jobs while the emulator still
booted. Suspicious-looking, but the suite durations prove the emulator ran, so I cannot substantiate a defect.

---

## 23. Net effect on the verdict

**Unchanged: C — corrections required.**

The five figures I had taken on trust all check out, and my "75 guards" was an undercount of a system that is
*better instrumented* than I reported. That strengthens the engineering side of the verdict — and makes the
documentation's 79 correct while my report carried the error.

It does not touch Findings A or B. Those remain: the deploy gate detachable five ways, and one `|| true`
defusing every count pin while four structural guards stay green. Nor does it touch Findings C (the false
deploy claim) or the missing changelog entries.

If anything the guard-count correction sharpens the central point: this project's guards have already been
hardened twice against the exact mistakes I made in reviewing them — name-based enumeration (§20) and
text-as-evidence (§14). The remaining holes are the ones no amount of text reading can close.

---

# Addendum C — fourth pass (rev 4): are the tests load-bearing, or merely present?

The brief's sharpest warning is *"do not confuse the existence of a test with production readiness."*
Addenda A and B established that 700 tests **run**, with exact-count pins that cannot be satisfied by an
empty run. They did not establish that the tests **assert** anything. A suite of 700 tests that execute code
without asserting would satisfy every guard in this repository. So I attacked it.

---

## 24. Static check: do the tests contain assertions?

```
test files: 58
test case declarations: 700
files referencing an assertion helper: 58/58
files with cases but no assertion helper: 0
```

Case declarations total **exactly 700** — the same number the CI pin demands — and every file references an
assertion helper. That rules out the crudest form. It does not prove the assertions are *consequential*, so I
confirmed behaviourally.

---

## 25. Behavioural check: break the code, see if the suite notices

Two mutations, each type-safe enough that `tsc` still emits `lib/`, so the tests run against genuinely
different behaviour rather than stale output.

**Mutation 1 — bypass the funded-escrow gate** (`escrowRelease.ts`):

```ts
if (false && job.escrowStatus !== "FUNDS_LOCKED_IN_ESCROW") {
```

That removes the check that escrow is actually funded before release — a money-path invariant.

```
# pass 666
# fail 20
```

**Mutation 2 — accept any arrival PIN** (`doorstepPin.ts`):

```ts
export function isValidPin(pin: unknown): boolean {
  return true;                       // was: /^[0-9]{4}$/ test
}
```

```
# pass 699
# fail 1
```

Both mutations were detected. On restore, the suite returned to **700 / 0 fail** each time.

**Interpretation.** The 700 tests are **load-bearing**: they fail when a security or money invariant is
broken, and the failures are proportionate (a core escrow invariant breaks 20 tests; a single PIN predicate
breaks 1). This is the opposite of a suite that exists to inflate a count, and it substantially raises
confidence in the areas those two files cover.

**Honest limit.** Two files out of 55 source modules is a sample, not a sweep. I chose them because they are
the highest-consequence areas (escrow release, arrival PIN), not because they were easy. A full mutation sweep
across all modules would be the rigorous version and is beyond a read-only audit.

---

## 26. An incidental confirmation of `check_build_freshness`

My first mutation attempt hit a type annotation (`amount: number`) and a second produced 4 `tsc` errors, so
`lib/` was stale and tests ran against old output — **700 pass, 0 fail, exit 0** on broken source.

`check_build_freshness` caught exactly that condition:

```
no functions/lib directory / stale artifacts ...
exit: 1
```

and returned **exit 0** after a clean rebuild. So the guard that exists to prevent "we tested the previous
compile" demonstrably does prevent it — verified by accidentally triggering the condition it guards.

---

## 27. Net effect on the verdict

**Unchanged: C — corrections required.**

This pass strengthens the engineering evidence (tests assert, and fail when invariants break) and adds nothing
to the defect list. Findings A and B are untouched by it: they concern guards, not tests, and no test in the
suite would catch a `|| true` added to a CI pin.

What it does change is the confidence attached to areas 6, 10, 13 and 14 in the §9 classification: those
rested partly on "tests exist and pass". They now rest on "tests exist, pass, and are known to fail when the
underlying invariant is broken."

---

# Addendum D — fifth pass (rev 5): the rules suite, and the one number that hides a skip

The 112 Firestore-rules tests are the highest-consequence suite in the repository: they are the security
rules. Revs 1–4 marked them `[CI]`, then `[CI-corroborated]` by duration (§22). I had never tried to run them
or read what they assert. This pass does both, as far as this sandbox allows.

---

## 28. The emulator is genuinely not runnable here (established, not assumed)

```
$ firebase emulators:exec --config firebase.json --only firestore --project demo-skills-exchange "..."
Error: Could not spawn `java -version`. Please make sure Java is installed and on your system PATH.
```

- `java` is absent (`java: command not found`).
- `firebase-tools@13.35.1` installs fine from the npm registry (an allowed host), so the *tool* is not the
  obstacle.
- No package in the dependency tree bundles a JRE (`find … -iname '*jre*'` → empty), and the only reachable
  package source is npm.

**Conclusion:** the rules and handler suites cannot be executed in this environment. All emulator evidence
remains `[CI]`/`[CI-corroborated]`. Stating this with the exact error is stronger than repeating "not
executable here".

---

## 29. What the rules suite asserts (static, and decisive)

Even unable to run it, the suite's shape answers the brief's warning about tests that exist but prove nothing:

| File | `test(` declarations | `assertSucceeds` | `assertFails` |
|---|---|---|---|
| `rules-test/firestore.rules.test.mjs` | **112** | 89 | **197** |
| `rules-test/storage.rules.test.mjs` | 10 | 0 (gated) | 0 |
| `rules-test/rem022.auth.mjs` | — | (auth flow) | — |

**112 declarations — exactly the CI pin.** And it is *denial-heavy*: 197 negative assertions against 89
positive. For security rules this is the correct ratio; a suite that only proved "the owner can read" would
prove almost nothing, because a rule of `allow read, write: if true` would also pass it.

---

## 30. FINDING F (LOW) — the pinned counts conceal 10 skipped tests

This is the one substantive new observation, and it is arithmetic rather than an opinion.

CI pins three numbers for the rules job (ci.yml:252–254):

```
grep -qx "# fail 0"     "$RUNNER_TEMP/rules.log"
grep -qx "# tests 122"  "$RUNNER_TEMP/rules.log"
grep -qx "# pass 112"   "$RUNNER_TEMP/rules.log"
```

`122 tests − 112 pass − 0 fail = 10 unaccounted`. Those ten are the gated Storage rules tests in
`storage.rules.test.mjs`, whose `skip` evaluates to a string unless `RULES_STORAGE_UPLOADS=1`:

```js
const skip = ENABLED ? false : "Storage uploads are rejected by the emulator in CI; see the header";
```

So a green rules job silently carries **ten skipped security assertions**, and no pin constrains the skip
count. If those ten were later deleted instead of gated, `tests` would fall to 112 and the pin would catch it —
so the *arithmetic* is protected. What is not protected is the *semantic*: nothing fails if the skips grow
from 10 to 20 by gating more tests, as long as the total stays 122.

**Mitigations already present, which is why this is LOW and not a defect:**

- `CHANGELOG.md:66` discloses it: *"…emulator 400s every upload with an empty body (REM-014) — so
  `storage.rules.test.mjs` stays gated at…"*.
- `prd.json` records **REM-014 as `VERIFICATION_PENDING`** — the honest status.
- The CI comment (ci.yml:241) explains that the gate was **tested by un-gating it once**, that all ten then
  failed with `storage/unknown`, and that *"the gate stays because a permanently red job for something no
  rule can fix trains people to ignore red."* That is the right call, argued from evidence.
- `storage.rules.check.mjs` runs as a separate static gate (ci.yml:273) so the file is not unexamined.

**Recommendation:** pin `# skipped 10` alongside the other three, so any change in the skip count fails the
job rather than being invisible. This is a one-line change and closes the only silent-skip path I found.

---

## 31. Net effect on the verdict

**Unchanged: C — corrections required.**

Adds one LOW finding (F) with a one-line remedy. It does not touch Findings A or B. It does raise confidence
in area 3 of §9: the rules suite is denial-heavy and its 112 count is real, not padded — the *opposite* of a
suite written to look thorough.

It also confirms the project's habit of documenting its own gaps: the storage skip is disclosed in the
changelog, marked `VERIFICATION_PENDING` in `prd.json`, and explained with the experiment that justified it.
The residual issue is that disclosure lives in prose while the CI pins are numeric.

---

# Addendum E — sixth pass (rev 6): the un-guarded status file

`REMAINING_TASKS.md` was the one required P6 document I had never opened. It turns out to be the most
detailed status file in the repository — 297 lines, 19 tasks, plus a 13-finding "NOT DONE" table — and it
contains **two stale claims** and one telling structural gap.

---

## 32. What the file gets right

Its self-assessment is largely accurate and unusually specific. For each of N1–N13 it states the defect, the
fix, the file/line evidence and the test that pins it, e.g.:

> **N1** … a worker quoting 400,000 on a 250,000 job was paid out of a 250,000 escrow. The accepted total is
> now written to `grandTotal`/`budget` … **in the same transaction as the status change**.

> **N8** … the branch read `affectedKeys().hasOnly([])`, which is true **only when no field changed at all**,
> so it allowed exactly the writes that do nothing and denied every real edit, the inverse of what its own
> comment claimed.

That is defect accounting of a high standard — it names the mechanism, not the symptom. Its summary is also
candid about the different populations of work (§33) and states plainly that **N12 is still true** ("No JDK
locally … every Android claim is CI-verified, not local"), which matches §1.3 of this report.

---

## 33. Refinement to Q10: there are two task populations, not one

Rev 1–3 quoted `prd.json`'s 44 non-DONE stories. `REMAINING_TASKS.md` tracks a *different* set — 19 tasks —
and reports "**Not implemented: 0**", with the remainder being verification gaps and one production blocker.
Both files are internally consistent; they simply answer different questions.

The honest formulation, which neither file states on its own:

| Population | Count | What it means |
|---|---|---|
| `prd.json` stories not DONE | **44** | open product/verification story points |
| `REMAINING_TASKS.md` tasks not implemented | **0** | of its own 19 |
| Blocked on external provisioning | 2 | `FIREBASE_SERVICE_ACCOUNT` (N9), MTN sandbox (task 18) |
| Blocked on local toolchain | 2 | JDK tasks 1, 2 (N12) |

So "nothing left to do" is false for a third reason beyond §11-Q10: even the file that says "not implemented:
0" lists six items under "What genuinely remains".

---

## 34. FINDING G (LOW) — two stale claims in `REMAINING_TASKS.md`

**(a) GitHub Actions billing, line 123:**

> `2. **Fix GitHub Actions billing** (Account oloyaisaac · Actions $0.00 / $0.00 · Usage blocked) → CI can run again.`

**This is no longer true.** CI runs. Of 100 recent completed runs: **94 success**, 3 failure, 3 cancelled, and
the three runs on `00cf672` all succeeded (§6). The unblocker is obsolete and a reader would conclude CI is
stalled.

**(b) A drifted number, line ~N13:**

> `node scripts/check_repo_hygiene.mjs` → passed, **491 files**

Actual today: *"Repo hygiene check passed: **471 tracked files**"*. Off by 20. The claim is in the "Evidence"
column of a fixed finding, so it reads as current fact.

Neither is a code defect. Both are the same failure mode as Finding C: **a status document that was true when
written and silently stopped being true.**

---

## 35. Why this keeps happening (the structural point)

`REMAINING_TASKS.md` is read by exactly one guard, `check_audit_numbers.mjs`, and only for **one number** —
the rules-suite size, in two places:

```js
problems.push(`REMAINING_TASKS.md says the rules suite has ${match[1]} tests; it declares ${actual}`);
problems.push(`REMAINING_TASKS.md says the suite executes ${match[1]} tests; it declares ${actual}`);
```

That guard is excellent at what it covers — it exists because those two numbers *had* drifted apart. But the
file's environment claims (billing, file counts, toolchain) are **unguarded**, and so they drifted.

This is the same asymmetry as Findings B and F: **numbers that are pinned stay true; numbers and claims that
are only written down do not.** Three of the six findings in this report (C, F, G) are instances of it, and
none of them is detectable by any of the 79 guards.

---

## 36. Checked and *not* stale

To avoid over-reporting, two claims I suspected and cleared:

- **N9's "the `FIREBASE_SERVICE_ACCOUNT` repository secret does not exist"** — consistent with deploy run
  `47277446035`, step 5 returns `present=false` and steps 6–8 skip (§6.2). **Accurate.**
- **`google-services.json` handling** — the invalid *root* copy is gone (the stated N13 fix), only
  `app/google-services.json` is tracked, and it contains no server credential. `secret_scan.mjs` allow-lists
  it deliberately and documents why (`AIza…` in a Firebase client config is an identifier, restrictable by
  API-key rules, not a secret). The `ui-now-activity*.txt` entries in that same allow-list match **zero
  tracked files**, so nothing unexamined is exempt. **Accurate and defensible.**

---

## 37. Net effect on the verdict

**Unchanged: C — corrections required.**

Adds Finding G (two stale claims, LOW). It does not touch A or B. It strengthens §33's answer to Q10 and
sharpens the report's central pattern: the repository's *pinned* numbers are reliable, its *written* claims
are not, and 79 guards check the first and ignore the second.

---

# Addendum F — seventh pass (rev 7): the three failures, and the decision the repo did not follow

This pass closes the last unread P6 document (`DECISIONS.md`, 1,822 lines) and the three unexplained
`failure` conclusions in the run census.

---

## 38. The three failed CI runs — explained, and all three were real

Addendum E counted 94 success / 3 failure / 3 cancelled of 100 completed runs and did not explain the
failures. They are not noise:

| Run | Commit | Branch | Failed job | Failed step |
|---|---|---|---|---|
| `47138644703` | `b578764` | `arena/15535ed2-…` | Backend build and tests | `npm run test:coverage` |
| `47139530891` | `2098b7d` | **`main`** | Backend build and tests | `npm run test:coverage` |
| `47157045954` | `32ccda9` | `arena/15535ed2-…` | Documentation checks | `check_build_freshness.mjs` |

All three occurred 2026-12-03 between 15:26 and 16:58 — i.e. *before* the F1–F8 remediation. The current
`main` passes both steps (run `47277446126`, `Backend build and tests` → **success**).

So: **every recorded failure in this repository is one the remediation fixed, and none is outstanding.** That
is a positive result the report previously omitted — rev 1–6 stated "all runs green" without acknowledging
that earlier runs were not.

One consequence of §2.2 worth noting: **all three failing commits were rewritten out of `main`**. Nothing in
`main`'s history leads to them. Only the run records survive as evidence that they happened, which means a
future reader browsing `main` alone would find no trace of the failures the remediation addresses.

The 3 cancelled runs are all `Android build` — cancels, not failures, and not evidence of defect.

---

## 39. `DECISIONS.md`: 1,822 lines, and one decision that outranks this report

`DECISIONS.md` contains 12+ dated decisions. The most important for an auditor is
**D-2026-11-19-2 — Evidence Standard: Executed, Read, Inferred, Unverified**:

> **Decision.** Every review claim must be labelled `OBSERVED` (a command was run), `READ` (source/doc
> inspected), `INFERRED` (reasoned from evidence) or `UNVERIFIED` (not executed). Historical logs are not
> admissible as current evidence. **A reviewer who could not execute required checks may not issue `PASS`;
> the maximum verdict is `UNVERIFIED`.**

This is a stricter standard than the one this audit was given, and it is the project's own. I have complied
with its *substance* throughout — every claim in this report is tagged `[EXEC]`, `[CI]`, `[SRC]` or marked
`[NOT-EXEC]`, and §1.3 states plainly that I could not execute Android, Gradle, emulator or Firebase checks.
My verdict is **C**, not PASS, precisely because I could not execute those checks. But I did not adopt the
decision's exact vocabulary, and I should have: it is the house rule.

**Applying it retroactively changes nothing in the verdict.** Under D-2026-11-19-2 the maximum I may issue for
areas 1, 2, 4, 9, 11, 12, 13, 16, 18, 19, 20, 21 is `UNVERIFIED` — which is exactly what §9 says in different
words (`INV`, `PI`, `BED`, `NI`). The two frameworks agree.

---

## 40. FINDING H (LOW) — the decision is invented and then abandoned

D-2026-11-19-2 is not merely documentation; it sets the rule for every review in this repository. It is
honoured in the *active status files*, sparsely:

| File | `OBSERVED`/`INFERRED`/`UNVERIFIED` labels |
|---|---|
| `AGENT_STATE.md` | 8 |
| `TASKS.md` | 3 |
| `docs/qa/TEST_STRATEGY.md` | 3 |
| `REMAINING_TASKS.md` | 1 |

…and **not at all** in the three review artefacts written most recently under it:

| Report | labels | equivalent hedging terms |
|---|---|---|
| `POST_MERGE_CI_REMEDIATION_REPORT.md` | **0** | "could not" ×2, "sandbox" ×3 |
| `CI_INTEGRITY_HARDENING_REPORT.md` | **0** | "could not" ×3, "sandbox" ×5 |
| `PR_178_INDEPENDENT_FINAL_REVIEW.md` | **0** | "could not" ×1, "sandbox" ×2 |

The reports do hedge honestly — they say what could not be run — but they do not use the four mandated
labels, so a reader cannot tell at a glance which sentence is `OBSERVED` and which is `INFERRED`. The rule
exists, is well-written, and is applied to status files while being skipped in the documents that most need
it.

This is the same pattern as Findings C, F and G, in its purest form: **a written standard with no mechanical
enforcement decays.** No guard checks for the labels; there are 79 guards.

**Recommendation:** either apply the four labels in review artefacts, or add a guard that requires the
vocabulary in any file matching `*REPORT*.md` / `*REVIEW*.md`. The second is cheap and in keeping with how
every other invariant in this repository is held.

---

## 41. Net effect on the verdict

**Unchanged: C — corrections required.**

Adds Finding H (LOW). Corrects a rev 1–6 omission by explaining the three historical failures and confirming
all three are fixed. The emulator, Android and deployment checks remain `UNVERIFIED` under the project's own
D-2026-11-19-2, which is why this report cannot and does not say PASS.

Cumulative finding count: **A, B (HIGH); C, D, E, F, G, H (MEDIUM/LOW)**. Eight findings, none of them a
crash, a data-loss path or a live security hole — and none of them something "nothing left to do" survives.
