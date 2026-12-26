# Repository Verification Report

**Scope:** read-only audit of `oloyaisaac/skills-exchange` at `968601b`.
**Date:** 2026-11-24.
**Constraint compliance:** no source file, `prd.json` or `requirement_file` was modified; no commit, push or deploy; no story created, renamed, merged or marked complete. Two temporary edits (a guard rule and a probe file) were made **solely** to prove that the self-tests execute; both were reverted and the tree verified clean.

---

## 1. GitHub history

| Item | Value |
|---|---|
| Current branch | `arena/15535ed2-skills-exchange` |
| HEAD | `968601b3ed5d48f9739e6efc2103f7a5d2f5be8a` |
| `origin/main` | `968601b3ed5d48f9739e6efc2103f7a5d2f5be8a` |
| HEAD == origin/main | **Yes** |
| Local `main` | `c33b27b` — **stale, 16 commits behind** |
| Working tree | **Clean** (no tracked or untracked changes) |
| Open PRs | 0 |

`git rev-parse main` returns `c33b27b`, which does **not** match remote. This is a local-branch staleness artefact, not a divergence: the work branch is level with `origin/main`.

### PR dispositions

| PR | State | Commit |
|---|---|---|
| #158–#169 | MERGED (squash) | `c33b27b` … `367ca46` |
| **#170** | **CLOSED — never merged** | — |
| #171 | MERGED | `f9b67a7` |
| #172 | MERGED | `c172e5b` |
| #173 | MERGED | `3140526` |
| #174 | MERGED | `968601b` |

### #170 redundancy — proven in code, not by claim

Three independent checks:

1. `git show origin/main:functions/src/index.ts` contains the ordered query `.orderBy("submittedAt", "asc")`.
2. `firestore.indexes.json` declares the matching `guarantor_submissions(status, submittedAt)` index.
3. `git show 367ca46 -- functions/src/index.ts` shows `+ .orderBy("submittedAt", "asc")` landing **inside** #169's squash.

The change #170 proposed was already present in `main` through #169, so closing it lost no work.

---

## 2. The six fixes

All six are the same bug class: **a `limit()` used as a correctness bound** — the answer is computed from an arbitrary prefix of the result set.

| # | Bug | Current location | Regression test | Load-bearing? |
|---|---|---|---|---|
| 1 | Queue SLA deadline computed from the wrong timestamp | `guarantorReview.projectQueueRow` ~:635–651 | `guarantorReview.test.mjs:807` | **Yes — proven** |
| 2 | Outstanding-only filter sorted on the wrong key | same module | `guarantorReview.test.mjs:822` | **Yes — proven** |
| 3 | Guarantor queue query unordered → arbitrary prefix | `index.ts:2430–2435` | none dedicated | No test |
| 4 | Refund escrow arithmetic over a truncated read | `index.ts:1660` (`MAX_REFUND_HISTORY=500`) | `refundStatus.test.mjs:95` | **Documentary only** |
| 5 | Prior-guarantor reuse scan truncated | `loadPriorGuarantors` `index.ts:3148` | `guarantorIntake.test.mjs:123` | **Pure rule only** |
| 6 | Safety metrics capped at 500 of 5000 | `getSafetyMetrics` ~:3670 | `reports.test.mjs:226` | Not truncation-sensitive |

**Reversion proof (fixes 1–2):** with `guarantorReview.ts` reverted under a backup, `node --test test/guarantorReview.test.mjs` produced failures at tests **26, 27, 28, 30, 31**; restoring the file (sha256 `6048c93d…`) returned 34/34 passing. These two fixes are genuinely load-bearing.

**Honest limits on the other four:**

- **Fix 3** has no dedicated test. It is query-shaped and covered only indirectly.
- **Fix 4's test is documentary.** It asserts the arithmetic of an unchanged pure function; `refundStatus.ts` contains zero references to `limit`, `collection` or `cap`. Reverting the query fix would not fail it.
- **Fix 5's test covers the pure rule only.** It hand-feeds `existing`; nothing exercises `loadPriorGuarantors` completeness.
- **Fix 6's tests** (`reports.test.mjs:226`, `handlers.emulator.mjs:1105`) use one incident, so they cannot detect the 500/5000 truncation.

**Escrow arithmetic:** 10,000 funded − 30 × 300 = 9,000 refunded. True remaining 500; a truncated read reports 3,500 — a **+3,000 phantom per job**.

---

## 3. The three guards

### `check_story_status` — 201 stories

Detects: non-vocabulary statuses, DONE stories with no evidence, UNVERIFIED notes opening with `evidence:` (inverse rule B-10), duplicate IDs, and `TASKS.md` drift.

Deliberately ignores: prose quality; whether evidence is *true*; filenames mentioned without an assertion.

**Selftest genuinely executes:** 4 positive cases (A-1…A-4) and 10 negative (B-1…B-10). Disabling the DONE-evidence rule made the selftest fail (`B-3 was not refused…`), proving it is not a no-op. Restored; now passes.

### `check_query_limits` — 90 list queries / 1 listener

**Pattern-based, not a list of the six fixed files.** It walks the source tree and matches query shapes. Proof: injecting `limit(250)` on an unfiltered collection in a brand-new file was **caught** with a precise diagnostic; removing it restored green. The fixed files appear only as selftest fixtures (e.g. `"pre-fix.ts"`). 12 selftest cases covering client queries, client listeners and server set-reads.

### `check_firestore_indexes` — 9 needed / 9 declared / 9 present

Detects three composite-index shapes: equality + `orderBy` on a different field; filter + `array-contains`; equality + range on a different field. Also detects **both** drift directions (missing index → runtime `FAILED_PRECONDITION`; unneeded index → deploy HTTP 400 aborting the whole deploy).

Limitations, both confirmed:
- Scans only `functions/src/*.ts`, so its own explanatory comment at :200–212 is out of scope.
- Cannot distinguish a **quote** from an **assertion** — a legitimate quoted claim is flagged.
- The "not part of the project" claim rule **has no selftest case**.

**Selftest genuinely executes:** neutering the composite rule produced 3 failures; restored, green.

---

## 4. Reconciling 202 vs 201

**The premise needs correction: the repository has never held 202 stories.**

| Point | Story count |
|---|---|
| Session base `3a40682` | **185** |
| `c33b27b` (PR #158) onward | **201** |
| HEAD `968601b` | **201** |

There are 201 stories, 201 unique IDs, zero duplicates. Statuses: **157 DONE / 9 UNVERIFIED / 26 IN_PROGRESS / 9 VERIFICATION_PENDING**.

The "202" figures in the workspace refer to a **historical test count**, not story totals — e.g. `TASKS.md:63` "backend 202/202" and `AGENT_STATE.md:505` "backend 202/202 on run 44758119327". That conflation, not a deleted story, explains the discrepancy. **No story was deleted, merged, renamed or reclassified.**

### Where the 16 extra stories came from

PR #158 added 16 `MATCH-*` stories (MATCH-001 … MATCH-016), taking 185 → 201, all entered as **DONE**. This matters beyond accounting: they are precisely the matching-engine requirements audited in §6.

### The nine UNVERIFIED (each genuinely blocked)

| ID | Why blocked |
|---|---|
| ADMIN-001 | Deliverable absent — an earlier promotion was wrong and correctly reverted |
| PAY-005 | Shape mismatch, re-confirmed |
| REG-001 | UGX 20,000 registration fee absent |
| REG-004 | Partially present only |
| COMM-002 | Feature not present, so its *removal* cannot be verified |
| LEGAL-001 | Disclaimer states the limit rather than implying coverage |
| AUTH-012 | A negative constraint on future work — no deliverable to verify |
| MAP-003 | Fallback not implemented as described |
| AT-004 | No E2E test; neighbouring AT stories being done is why it must not be assumed |

All nine notes open with `none:`, as the guard requires.

---

## 5. Test, build and CI status

**Local (actually executed this session):**

- `cd functions && npm run build && npm test` → **681 tests, 681 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo** (node v22.22.3).
- `node --test test/matching*.test.mjs` → **204 tests, all pass**.
- Five targeted regression runs → 1 pass / 0 fail each.
- `node scripts/{check_story_status,check_query_limits,check_firestore_indexes}.mjs` → all green.

**CI (GitHub Actions) — 10/10 pass** on #168, #172, #173, #174: Auth emulator (OTP → real UID); Backend build and tests; Backend handler tests (Firestore emulator); Compile and unit tests; Documentation checks; Firestore rules tests (emulator); Release build (R8 + shrink); SOS dispatch trigger (emulator); Secret scan; Supply chain (SBOM, licences, hygiene).

**Android:** `android.yml` green at HEAD (`47131034074`) and for the two runs cited in story evidence (`46909927808`, `46900248745`) — both verified to exist with matching SHAs.

**Emulator / Android locally: cannot run.** `firebase` and `java` are both absent from this sandbox. All emulator, rules, SOS-trigger and Gradle evidence is **CI-only**, never local.

---

## 6. Matching engine — verified against source

The engine is **wired into production**, not a standalone library: `functions/src/index.ts` imports nine symbols from `matching/*`, and 10 modules are covered by 11 test files.

| Area | Verdict | Evidence |
|---|---|---|
| Availability & location tracking | **Present** | `availability.ts`; stale after 2 min, 45 s publish interval, 75 m movement, 1 km accuracy ceiling |
| Geohash discovery | **Present** | `encode`/`decodeCell`; `MAX_CELLS=30` enforced before query construction |
| Eligibility filtering | **Present** | `availability.ts`, `discovery.ts` |
| Ranking | **Present** | `RANKING_WEIGHTS`: proximity .35, reliability .25, rating .2, acceptance .1, fairness .1; Laplace smoothing k=5; neutral below 3 ratings |
| 3-worker groups | **Present** | `candidatesPerGroup: 3` |
| Radius expansion | **Present** | ladder `[5, 10, 15]` km; `nextRadiusKm` advances only when a ring is exhausted *and* its budget is spent |
| Acceptance windows | **Present** | `acceptanceWindowMs: 25_000`; `classifyAttemptEnd` |
| Atomic assignment | **Present** | `acceptDispatch` reads both docs **inside** `runTransaction`; decision is the pure `decideAcceptance` |
| FCM | **Present** | `buildOpportunityNotice`, `sendEachForMulticast` |
| Customer UI | **Present** | `MainScreen.kt`, `CustomerMatchingState` |
| Worker opportunity UI | **Present** | `OpportunityCard.kt`, `OpportunityPresentation.kt` + test |
| Retries | **Present** | `maxAttemptsPerRadius: 10`; `EXPIRED` classification |
| Firestore rules | **Present** | `firestore.rules:817` — client create/update/delete `if false` |
| Concurrency test | **Present** | `handlers.emulator.mjs:1536` — true `Promise.allSettled` race, exactly one winner |
| Deployment | **Not deployed — correctly** | `deploy.yml` is green because `FIREBASE_SERVICE_ACCOUNT` is absent; it warns and deploys nothing |
| Production readiness | **Documented, honest** | `MATCH-016` states *nothing* in this phase is deployed |

**Minor issue found:** in `eligibility.ts:48`, the comment "A candidate with no location is never eligible" is attached to `maxAttemptsPerRadius`. The rule itself *is* enforced in five places (`availability.ts:120,125,127,236`; `dispatchRunner.ts:195`) — the comment is simply misplaced on the wrong constant. Comment-only; no behavioural defect.

---

## 7. Restrictions observed

Source, `prd.json` and `requirement_file` untouched; no commit, push or deploy; no story created, renamed, merged or marked complete; nothing reclassified to improve totals; no test described as passing unless it executed.

---

## 8. Outstanding issues and recommended next actions

**Outstanding issues**

1. **Three of six fixes lack load-bearing tests** (3, 4, 5) — the fixes are in the source, but a regression would not be caught. Fix 4's test is documentary.
2. **Fix 6's tests cannot detect truncation** — they use a single incident against a 500/5000 cap.
3. **`check_firestore_indexes` has no selftest for its claim rule**, and cannot tell a quote from an assertion.
4. **Local `main` is stale** at `c33b27b` and should be reset before any further local work.
5. **"8 indexes" notes are stale** — the true count is 9.
6. **Nothing is deployed**, by design; the hardened rules are not live on any project.
7. **Missplaced comment** at `eligibility.ts:48`.

**Recommended next actions** (not performed — outside a read-only mandate)

1. Add a truncation-sensitive test for fix 6 (more than 500 incidents) and a completeness test for `loadPriorGuarantors` (fix 5).
2. Replace fix 4's documentary test with one that fails when the query is re-limited.
3. Add a selftest case for the `check_firestore_indexes` claim rule.
4. Correct the stale "8 indexes" notes to 9.
5. Reset local `main` to `origin/main`.
6. To make deployment real, configure `FIREBASE_SERVICE_ACCOUNT` with the roles named in `deploy.yml`'s header — then deploy the rules, which currently protect nothing because they are not live.
