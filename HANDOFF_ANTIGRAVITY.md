# Handoff brief — Skills Exchange, Prompt-5 verification

**Written:** 2026-11-24 · **Branch:** `arena/15535ed2-skills-exchange` · **Head:** `a63b3ca`
**Base:** `3a40682` (= `main`) · **PR:** [#54](https://github.com/oloyaisaac/skills-exchange/pull/54), OPEN, `MERGEABLE`/`CLEAN`, 7 commits
**Repository:** `github.com/oloyaisaac/skills-exchange`

This file is written so that an agent with no memory of the previous sessions can pick the work up. It
states what is done, what is **not** done, and what would look like progress but not be.

---

## 1. Where the project actually stands

Prompt-5 is a **strict sequential independent verification** of fifteen reviewer assignments (R01–R15).
One reviewer at a time, in order, no skipping.

| Reviewer | Status |
|---|---|
| R01 Principal Architect | VERIFIED COMPLETED (instruction file deleted, text in report §9) |
| R02 Senior Android (Kotlin/Compose) | VERIFIED COMPLETED (instruction file deleted, text in report §9) |
| R03 Backend & Cloud Functions | VERIFIED COMPLETED (instruction file deleted, text in report §9) |
| **R04 Data & Persistence Integrity** | **PARTIALLY VERIFIED — NOT APPROVED** ← current position |
| R05–R15 | NOT VERIFIED — do not open any of them |

**R04's verdict:** 5 of its 6 passing conditions pass. **Condition 6 fails** — "a documented single
representation for money/time". `Money.kt` no longer claims one representation (it did before PR #54); it and
`DECISIONS.md` `D-2026-11-20-15` now honestly document **two**. The failure is the storage: the database still
holds a REAL representation alongside the INTEGER minor-unit one, so the condition — which asks for *one* — is
unmet. Honest documentation of a dual representation is progress, not a pass.

### The number that matters

Schema `app/schemas/.../34.json` still contains **14 REAL money columns plus 2 REAL display mirrors**:

```
job_posts:      budget, materialsCost, safetyFee, laborHours, laborRate, laborTotal,
                materialsSubtotal, platformFee, grandTotal, emergencyAddonAmount,
                materialAdvanceAmount, calloutFee, recurringNegotiatedRate   (13)
job_quotes:     proposedRate                                                  (1)
service_providers: hourlyRate                                                 (1)
service_providers.walletBalanceDisplay, user_profiles.walletBalanceDisplay     (2 mirrors)
```

Against that, four tables **are** INTEGER minor units: `wallet_ledger`, `wallet_withdrawals`,
`job_quotes.totalQuoteMinor`, `disputes.resolutionAmountMinor`.

(The 34 REAL columns in the schema also include `distanceMiles`, `rating`, `latitude`, `longitude`,
`faceMatchResult`, `proposedHours` and three `*_recovery.originalReal` quarantine columns — those are not
money, or are deliberate preservation of original values. Don't confuse the two counts.)

**Until VC-05 is implemented, R04 cannot pass.** Green CI cannot change that.

---

## 2. What is committed on this branch

| Commit | Content |
|---|---|
| `28ff355` | Quote preview derives from `Money.toMinorUnits` (was `toLong()` truncation, so 1.125 × 1 h previewed "UGX 1" while 113 minor units were stored). Unrepresentable totals refused, Submit disabled. One rendering per amount. Export declares its real scope. |
| `a606f87` | Fixes the compile error CI found, **plus** moves every local row id to `util/LocalIds` (see §3) |
| `cdf8532` | Test-source compile fix (`"$prefix_"` parsed as identifier `prefix_`) |
| `81a7d62` | The six test failures CI found — all in tests added by this work |
| `c4dc11f` | Scroll the submit button into view before tapping it |
| `a83ecc3`, `a63b3ca` | Evidence records in `VERIFICATION_EXECUTION_STATE.md` |

### Working, evidenced by CI

- **Android build 45367828530** (push, `c4dc11f`): compile, 582 JVM unit tests, Android Lint, lint gate, JaCoCo gate, release/R8 — all green.
- **Android build 45370969856** (PR, `a83ecc3`): same, first attempt.
- **Android build 45370957040** (PR, `a63b3ca`): same, first attempt.
- **CI 45368959912** (PR): backend build, 29 handler tests on the Firestore emulator, rules emulator, documentation checks, secret scan, supply chain.

### The identifier finding (the most valuable thing here)

The original claim was "quote-path ids are unique". That was **too narrow**. Every locally generated id
was `<kind>_<millis>`, and every one of those tables is inserted with `OnConflictStrategy.REPLACE`. Under
REPLACE a repeated primary key is **not** a duplicate-key error — it is the same row, so the second write
replaces the first. Two rows in one millisecond is ordinary (retry, drain loop, double tap). It was
silently destroying:

- status-audit entries — the history of a job's state changes
- ratings and skill endorsements
- user reports and disputes
- **queued pending actions** — work that was never done, with no error anywhere
- notifications (four separate KYC sites shared one id per millisecond)
- chat lines
- job posts — the id is *also* the Firestore document id (`jobs/<id>`), so a second post in one tick overwrote the first document

Fixed in `app/src/main/java/com/example/util/LocalIds.kt`, shape `<prefix>_<13-digit millis>_<uuid>`.
The stamp keeps the `ORDER BY id ASC` chat ordering that makes a bare UUID wrong; the suffix satisfies
REPLACE, which makes a bare stamp wrong. **Neither constraint alone is sufficient** — the file says so, and
the comment should survive future "simplification".

---

## 3. What is NOT done — the actual work remaining on R04

These are recorded as correction items (VC-xx). A verifier may not fix them — a verifier that fixes what it
verifies is not verifying — so they were handed to an implementation pass. **They are all still open.**

| ID | Blocker? | Task |
|---|---|---|
| **VC-05** | **decision** | **Complete as worded** — the "narrow the claim honestly" route is done and verified (mirrors renamed, all 16 REAL money columns documented, `D-2026-11-20-15` present). The open question is a *contradiction*: VC-05 accepts a narrowed claim, condition 6 demands a **single** representation. Owner must choose: **(A)** enforce singularity via the ~500-site conversion, or **(B)** amend condition 6 to accept a documented dual representation. |
| **VC-08** | **yes** | Owner decision needed: recovery policy for invalid/unrepresentable v27 wallet amounts. `v34` quarantines them but has **no unquarantine path**, and the server `getWallet` returns ≤50 entries plus an aggregate that is not a complete mapping to device rows. **Do not change financial outcomes without the owner's policy decision.** |
| VC-06 | partly | Guard exists, `--selftest` passes, CI-wired. The §8 evasion (an unclassified TEXT money field) is now **fixed and regression-tested**. It remains **lexical/heuristic**: it skips nested/raw/dynamic SQL and indirect flows and has **no `JobMoney.splitProbe` provenance check**, so green there is still not money correctness. |
| ~~VC-07~~ | **closed 2026-11-24** | Already fixed in code: the chain test asserts `(11 until 34)` and `app/schemas/.../README.md` explains that `exportSchema` was off for 11–26 and why those versions are covered by execution instead. The stale "11→28" text survived only in verification documents. |
| VC-01/02/03/04 | no | Carried from R01–R03: `prd.json` REM-001/REM-004 statuses; the god-class roadmap has no slice started (`SkillsExchangeRepository.kt` and `SkillsExchangeViewModel.kt` are ~3.3k lines each); `EscrowAndProofSheet.kt:1430` says "Payout Dispatched"/"Funds sent" while the server has only an accepted `PAYOUT_PENDING`; a stale comment in `functions/src/index.ts:2215`. |

**Known, unfiled:** `CurrencyRegion.formatCompact` floor behaviour and the locale-default `"%.2f"`;
`${proposedHours}` interpolated raw in a quote chat message; the Swahili strings are still DRAFT.

---

## 4. Where to read before doing anything

Take these in order. Do not reconstruct state from this brief alone — the repo is the source of truth.

1. `VERIFICATION_EXECUTION_STATE.md` — live position, VC table (§3), deletion policy (§4), independence limits (§5). The dated entries at the bottom are the honest history, including failures.
2. `VERIFICATION_MASTER_REGISTER.md` — the 15-row register and totals.
3. `verification/reports/VERIFICATION_04.md` — the R04 report. §1 is the six conditions; §3 is why condition 6 fails.
4. `reviewers/DATA_REVIEWER.md` and `review_results/prompt2/REVIEW_04.md` — the assignment and the original FAIL.
5. `DECISIONS.md` — `D-2026-11-20-15` (the v34 REAL plan, unimplemented), `D-2026-11-20-16` (displayed money from the storage rule; id uniqueness vs `ORDER BY id ASC`; export scope), fee-rounding and vocabulary.
6. `AGENTS.md` — working rules and guard scripts.

## 5. How to run things

```bash
# The 18 guard scripts (all should pass; see the caveat below)
for f in scripts/check_*.mjs; do node "$f" || echo "FAIL $f"; done

# Android compile + 582 unit tests + lint + release build — needs a JDK and Android SDK
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleRelease
```

**`check_lint_report.mjs` fails locally by design** — it reads `app/build/reports/lint-results-debug.xml`,
which only a Gradle lint run produces. That is the one expected red.

**CI cannot be run locally for Android** in the previous sandbox (no JDK/SDK, no Google Maven). Logs are
unreadable via the API there; the workflows publish diagnostics to the **`ci-logs`** branch on failure —
clone that branch and read `ci-logs/compile.log`, `ci-logs/unit-tests.log` and `ci-logs/test-results/*.xml`.
If you have a working JDK + Android SDK in Antigravity, **that is the single biggest improvement** — you can
compile before pushing instead of discovering defects one CI round at a time.

## 6. Rules that must not be broken

These are programme decisions already made. They are not preferences.

1. **A verifier never edits what it verifies.** Corrections go back as VC-xx for a separate implementation pass.
2. **Reviewer order is fixed.** R04 is re-verified in place; **no later reviewer opens until it passes.** R05 stays closed.
3. **Instruction-file deletion is deliberate and recorded.** A *verified* reviewer's file is `git rm`'d only after its full text is preserved in the verification report §9 and every inbound reference is repointed. Unverified instruction files are retained.
4. **No document may describe the project as production-ready.** `UNVERIFIED` statuses are recorded gaps, not reassurance.
5. **Never re-serialise `prd.json`** with a JSON pretty-printer — it reformats the whole 432 KB file. Use anchored string replacement, then validate with `json.loads` and check `git diff --stat` is small.

## 7. Traps that already cost a session

- **A green money guard is not money correctness.** `check_money_representation.mjs` is lexical. Do not cite it as evidence for condition 6.
- **Rounding a legacy REAL rate changes the announced price.** 1.125 → 1.13. Display it exactly via `Money.legacyMajorUnitsText`; do not reintroduce a rounding-based "legacy rate formatter".
- **Unrepresentable totals:** `Money.toMinorUnits` returns null for NaN/±Inf/1e300; the sheet must show `UGX —` and refuse submit. `previewMinor` also rejects totals below 1 minor unit so preview and repository agree in both directions.
- **A pure-UUID chat id breaks the transcript** (`chat_messages` is read `ORDER BY id ASC`). A millisecond-only id loses rows. Use `LocalIds`.
- **Double-claiming "unique" after fixing one path** is what made the previous claim wrong. If you fix one id site, grep for the whole class: `grep -rn 'id = "[a-z_]*\${' app/src/main --include=*.kt`.
- **Compose tests: the sheet header is also "Submit Quote"**, so `onNodeWithText` matches two nodes — use `hasText(...) and hasClickAction()`, and `performScrollTo()` before a click inside a scrollable bottom sheet.
- **`org.json` is a stub on the plain-JVM classpath** (every method throws "not mocked") — any test touching it needs `@RunWith(RobolectricTestRunner::class)`.
- **`robolectric.properties` pins `sdk=34`** because Robolectric 4.16 has no `android-all` jar for `compileSdk 37`. Every sandboxed suite therefore downloads that artifact at runtime, so the whole JVM suite is coupled to Maven Central. This caused 8 suites to fail once with `Failed to fetch maven artifact` and pass on retry — it was infrastructure, not code, and the same commit had run 582/582 green minutes earlier. If you see it, check whether the same tree passed before assuming a defect.

## 8. Suggested order for the next session

1. Read §4's five documents. Confirm the position yourself; do not trust this brief.
2. Decide, with the owner, the **VC-05 policy**: complete the minor-unit conversion, or narrow the claim. This is a product decision, not a coding one — it changes what the app promises about money.
3. Implement VC-05 (a migration + `DECISIONS.md` record) or the narrowed claim. Either way add the record.
4. VC-08 needs the owner's recovery policy **before** any financial behaviour changes.
5. Only then re-verify R04 against the six conditions, independently, and write `VERIFICATION_04.md` §10 onward.
6. R05 opens only after R04 passes.

**Nothing in this branch makes the project production-ready, and no document may say otherwise.**
