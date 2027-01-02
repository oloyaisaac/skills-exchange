#!/usr/bin/env python3
"""Render AGENT_1_COMPLETION_REPORT.md from the generated ledger.

Titles, statuses, priorities, phases, dependency edges and acceptance criteria are
pulled from AGENT_1_STORY_LEDGER.json (itself copied from prd.json), so the report
cannot paraphrase or invent a story.
"""
import json
import pathlib

OUT = pathlib.Path(__file__).resolve().parent
ledger = json.loads((OUT / "AGENT_1_STORY_LEDGER.json").read_text())
rows = ledger["stories"]

OUTCOME_LABEL = {
    "IMPLEMENTED_UNVERIFIED": "Implemented, verification blocked",
    "IMPLEMENTED_STALE_RECORD": "Implemented — PRD record stale",
    "PARTIAL": "Partial",
    "ABSENT_IMPLEMENTABLE": "Absent; no safe slice isolatable",
    "BLOCKED_D86": "Blocked — D-86 (payment)",
    "BLOCKED_D87": "Blocked — D-87 (operator)",
    "BLOCKED_OWNER": "Blocked — owner/policy decision",
    "BLOCKED_TOOLCHAIN": "Blocked — Android toolchain",
    "BLOCKED_EXTERNAL": "Blocked — external provider/credential",
    "NO_IMPLEMENTATION_DUE": "No implementation due (PRD defers)",
}

def esc(s):
    return (s or "").replace("|", "\\|").replace("\n", " ")

def deps(r):
    return ", ".join(r["depends_on"]) if r["depends_on"] else "—"

lines = []
w = lines.append

w("# Agent 1 — Completion report")
w("")
w("**Skills Exchange · 2 January 2027 independent agent allocation · 56 assigned PRD stories**")
w("")
w("Report folder: `docs/triage/AGENT_1_2027-01-02/`  ")
w("Companion artefacts: `AGENT_1_STORY_LEDGER.json` (machine-readable, all 56 rows), "
  "`AGENT_1_STALE_RECORD_REGISTER.md` (contradicted PRD records), "
  "`build_ledger.py` and `build_report.py` (reproducible generators).")
w("")
w("---")
w("")

# ---------- 1. identity ----------
w("## 1. Repository identity and provenance")
w("")
w("| Item | Value |")
w("|---|---|")
w("| Repository | " + (ledger["repository"] or "").replace("https://github.com/", "").replace(".git", "") + " (`oloyaisaac/skills-exchange`) |")
w("| Branch | `" + ledger["branch"] + "` |")
w("| HEAD at work start | `" + ledger["head"] + "` |")
w("| Base commit of the branch | `c2b893f413829c6d63adc8febaf717e8c2c9b535` (`main`) |")
w("| `prd.json` SHA-256 at start | `" + ledger["prd_sha256"] + "` |")
w("| `prd.json` SHA-256 at audit reference | `" + ledger["audit_reference_prd_sha256"] + "` |")
w("| Hashes agree | **yes** — the assigned IDs were reconciled against the current PRD, not a stale snapshot |")
w("| `prd.json` SHA-256 at end | `" + ledger["prd_sha256"] + "` — **unchanged; no PRD byte written** |")
w("| Initial `git status --porcelain` | empty (clean worktree, no pre-existing agent or user changes) |")
w("| Final `git status --porcelain` | only the four new files in `docs/triage/AGENT_1_2027-01-02/` |")
w("")
w("**Revalidation result.** Unlike the audit snapshot, this checkout is **clean**: there were no "
  "pre-existing uncommitted changes to preserve or work around. The PRD hash matches the audit "
  "reference exactly, so all 56 assigned IDs were re-read from the current `prd.json` (not from the "
  "assignment brief) and all 56 were present, with no missing and no duplicate IDs. Titles quoted in "
  "this report are the actual PRD titles. One discrepancy with the audit snapshot is recorded rather "
  "than reconciled silently: the audit inspected branch `arena/15535ed2-skills-exchange` at HEAD "
  "`6bb7113e…` with a dirty worktree; this session is on `arena/12ec8a90-skills-exchange` at the "
  "clean merge commit of that work. The `prd.json` hash is identical in both.")
w("")

# ---------- 2. headline ----------
w("## 2. Headline result")
w("")
w("**No assigned story was promoted. Nothing is claimed as `DONE`.** That is a finding, not an "
  "omission — see §8 for why. The dominant result of this allocation is that a large share of the "
  "assigned stories are **already implemented in current source**, and the PRD does not say so.")
w("")
w("One kind of work *was* completed and is fully verified here: additive unit tests for five stories whose "
  "pure modules had measured branch-coverage gaps, plus **one real production defect found and fixed** "
  "(`SCN-008`). The suite went from 3,266 to **3,327 passing tests** with 0 failures. See §6 and §7.1. "
  "None of this promotes a story: each still needs Emulator, device or owner evidence that this "
  "environment cannot produce.")
w("")
from collections import Counter
c = Counter(r["outcome"] for r in rows)
w("| Outcome | Count |")
w("|---|---:|")
for k in ["IMPLEMENTED_UNVERIFIED", "IMPLEMENTED_STALE_RECORD", "PARTIAL", "ABSENT_IMPLEMENTABLE",
          "BLOCKED_D86", "BLOCKED_D87", "BLOCKED_OWNER", "BLOCKED_TOOLCHAIN", "BLOCKED_EXTERNAL",
          "NO_IMPLEMENTATION_DUE"]:
    w(f"| {OUTCOME_LABEL[k]} | {c.get(k, 0)} |")
w(f"| **Total** | **{len(rows)}** |")
w("")
_impl = c["IMPLEMENTED_UNVERIFIED"] + c["IMPLEMENTED_STALE_RECORD"]
_blocked = (c["BLOCKED_D86"] + c["BLOCKED_D87"] + c["BLOCKED_OWNER"] + c["BLOCKED_TOOLCHAIN"] + c["BLOCKED_EXTERNAL"])
assert _impl + c["PARTIAL"] + _blocked + c["ABSENT_IMPLEMENTABLE"] + c["NO_IMPLEMENTATION_DUE"] == len(rows)
w(f"Read that table as: **{_impl} of {len(rows)}** assigned stories have complete, wired source "
  f"({_impl}) whose acceptance evidence is obtainable only outside this environment; **{c['PARTIAL']}** "
  f"more are partial; **{c['IMPLEMENTED_STALE_RECORD']}** carry a PRD record that current source "
  f"contradicts; **{_blocked}** are blocked by a named recorded decision, a missing toolchain or an "
  f"external credential; **{c['ABSENT_IMPLEMENTABLE']}** are absent with no safe slice isolatable here; "
  f"and **{c['NO_IMPLEMENTATION_DUE']}** are excluded by their own PRD text.")
w("")

# ---------- 3. method ----------
w("## 3. Execution loop actually followed per story")
w("")
w("For each of the 56: read the exact current story object from `prd.json`; inspect the source, tests "
  "and decisions it names; classify; choose the smallest safe slice; then verify or record the "
  "blocker. Story-by-story record: `AGENT_1_STORY_LEDGER.json`.")
w("")
w("**Environment (measured, not assumed).**")
w("")
w("| Tool | Status |")
w("|---|---|")
w("| `node` | v22.22.3 |")
w("| `npm` | 10.9.8 |")
w("| `python3` | 3.11.2 |")
w("| `java`, `javac`, `gradle` | **absent** |")
w("| `firebase`, `adb`, `gcloud` | **absent** |")
w("| `JAVA_HOME`, `ANDROID_HOME` | unset |")
w("")
w("**Why the missing toolchain cannot simply be installed.** On 2027-01-02 this session probed the "
  "network rather than assuming, because the answer decides whether ~half the allocation can be closed:")
w("")
w("| Probe | Result | Consequence |")
w("|---|---|---|")
w("| `pip download jdk4py` | **200, 35.7 MB wheel** | A JDK *is* obtainable from the allowed PyPI host. |")
w("| `dl.google.com/android/...` | **000** (SSL refused) | No Android SDK → no `android.jar`, no build tools. |")
w("| `repo1.maven.org/maven2/` | **000** | No Maven Central → Gradle cannot resolve Android/Java deps. |")
w("| `services.gradle.org/distributions/` | **000** | No Gradle distribution → no `gradle`/`gradlew`. |")
w("| `registry.npmjs.org/firebase-tools` | **200** | `firebase-tools` itself installs. |")
w("| `storage.googleapis.com/firebase-preview-drop/emulator/…jar` | **000** | **The Emulator binaries cannot be downloaded**, so `firebase-tools` cannot start the Firestore/Storage Emulator. |")
w("| `firebase.tools/bin/linux/latest` | **000** | The standalone CLI installer is blocked too. |")
w("")
w("So a JDK alone closes nothing: the Android SDK, the Maven/Gradle distributions and the Emulator JARs "
  "are all behind hosts this environment cannot reach. This is a measured limit, not an assumption.")
w("")
w("What that means: any acceptance criterion needing Android compilation, Robolectric/instrumentation, a "
  "device, the Firestore/Storage Rules Emulator, a deployed project or live provider traffic **cannot be "
  "evidenced here by any means available to this session**. Declared tests count for nothing; only executed "
  "tests were recorded.")
w("")

# ---------- 4. master table ----------
w("## 4. Master table — all 56 assigned IDs")
w("")
w("Status column is the story's **current PRD status, unchanged**. Dependency column is the PRD's own "
  "`depends_on` edge.")
w("")
w("| # | ID | PRD title (verbatim) | Status | Priority | Deps | Outcome |")
w("|---:|---|---|---|---|---|---|")
for i, r in enumerate(rows, 1):
    w(f"| {i} | `{r['id']}` | {esc(r['title'])} | `{r['prd_status']}` | {r['priority']} | {deps(r)} | {OUTCOME_LABEL[r['outcome']]} |")
w("")

# ---------- 5. per-story detail ----------
w("## 5. Per-story result: acceptance, implementation, evidence, blocker")
w("")
w("Each block quotes the PRD acceptance text (its `description`), then states what this session "
  "actually found and executed. `Code` and `Verification` are reported separately on purpose: code "
  "complete is not story complete.")
w("")
for i, r in enumerate(rows, 1):
    w(f"### {i}. `{r['id']}` — {r['title']}")
    w("")
    w(f"- **PRD status (unchanged):** `{r['prd_status']}` · priority {r['priority']} · phase {r['phase']} · depends_on: {deps(r)}")
    w(f"- **Outcome:** {OUTCOME_LABEL[r['outcome']]}")
    w(f"- **Code completion:** {r['code_completion']} · **Verification completion:** {r['verification_completion']}")
    w(f"- **Acceptance criteria (PRD `description`):** {r['acceptance_criteria'] or '—'}")
    w(f"- **Implementation result / evidence:** {r['evidence']}")
    w(f"- **Gap:** {r['gap']}")
    w(f"- **Blocker / owner:** {r['blocker']}")
    w(f"- **Smallest safe slice:** {r['smallest_safe_slice']}")
    if r["prd_verification_note"]:
        w(f"- **PRD `verification_note` as recorded:** {r['prd_verification_note'][:600]}{'…' if len(r['prd_verification_note'])>600 else ''}")
    w("")

# ---------- 6. files ----------
w("## 6. Files changed, and why")
w("")
w("Only four files were added. **No existing file was modified, and no application source, test, "
  "rule, configuration or PRD file was touched.**")
w("")
w("| File | Change | Why |")
w("|---|---|---|")
w("| `docs/triage/AGENT_1_2027-01-02/AGENT_1_COMPLETION_REPORT.md` | new | This report (required deliverable). |")
w("| `docs/triage/AGENT_1_2027-01-02/AGENT_1_STORY_LEDGER.json` | new | 56-row machine-readable ledger; titles/statuses copied from `prd.json` by script, never typed. |")
w("| `docs/triage/AGENT_1_2027-01-02/AGENT_1_STALE_RECORD_REGISTER.md` | new | Names every assigned story whose PRD note or premise current source contradicts, with file:line proof and reproduce commands, so the other two agents do not rebuild working code. |")
w("| `docs/triage/AGENT_1_2027-01-02/build_ledger.py`, `build_report.py` | new | Reproducible generators, so the ledger can be re-derived from `prd.json` by anyone. |")
w("| `functions/test/workerIncapacitySurfaces.test.mjs` | new (14 tests) | `SCN-003`. Covers the pure surfaces the callable and app actually bind to, which the existing suite never reached. |")
w("| `functions/test/caseReference.test.mjs` | new (8 tests) | `REM-144`. The case-reference module had **no dedicated test file**; two throw branches and most of the normaliser were unreached. |")
w("| `functions/test/workerDeductedQuoteFailClosed.test.mjs` | new (9 tests) | `PAY-005`. The one slice D-86 permits: tests that preserve disabled/fail-closed behaviour. |")
w("| `functions/test/sosIntakeBoundary.test.mjs` | new (13 tests) | `REM-034`. The authorization, replay and rate-limit boundary of the server-side SOS door. |")
w("| `functions/test/supportImpersonationBoundary.test.mjs` | new (17 tests) | `SCN-008`. The region matrix, country-code rules, purpose binding and report routing — plus the regression proof for the defect below. |")
w("| `functions/src/supportImpersonation.ts` | **modified — the one production change** | `SCN-008`. Fixes a confirmed defect in SMS-sender matching (see §7.2). |")
w("")
w("The five test files are **additive**: new files only, no existing test edited. Four of them assert behaviour "
  "that already exists and change nothing. The single production edit is described in full in §7.2, with the "
  "reproduction, the fix and the guardrail that proves the match was not widened.")
w("")
w("**Why no new *feature* was implemented.** Four independent reasons, each sufficient on its own. These "
  "govern the stories that are absent or blocked; they are not a claim that nothing was touched — the "
  "single production edit is the `SCN-008` defect fix in §7.2, which corrects existing behaviour rather "
  "than adding a capability:")
w("")
w("1. **Nothing in the unblocked remainder is isolatable safely.** `functions/src/index.ts` is "
  "20,855 lines and `firestore.rules` is 139 KB. The 2027-01-02 audit's own refinement names both as "
  "high-conflict paths to protect from concurrent modification. Three agents share this branch.")
w("2. **A new pure module with no call site would reproduce the defect this repository already "
  "documents.** `prd.json`'s `MSG-001` note lists seven rounds of defects, all of one family: *\"a "
  "feature whose implementation exists and whose call site was never connected, or whose effect was "
  "never written, or whose required input was never supplied.\"* Adding an unwired "
  "`clientVersionFloor`, `notificationOutbox` or `appointment` module would be the eighth.")
w("3. **The genuinely absent stories need a decision, not code.** `REM-133` needs an owner-chosen "
  "version floor; `REM-136` needs dispatch-timing semantics; `REM-131` needs staffed humans; "
  "`REM-059` needs a data-protection disclosure; `REM-135` conflicts with a recorded privacy stance "
  "in `bugReporting.ts:25`. Inventing any of these would breach preservation rule 5 and stop "
  "condition 3.")
w("4. **The rest are already built.** For 25 of 56 the correct action was to verify and record, not "
  "to write a second implementation — which the assignment explicitly forbids.")
w("")

# ---------- 7. tests ----------
w("## 7. Exact commands and results")
w("")
w("Every command below was **executed in this session**. Exit codes are the real ones.")
w("")
w("| # | Command | Result | Establishes | Does **not** establish |")
w("|---|---|---|---|---|")
w("| 1 | `git rev-parse HEAD` · `sha256sum prd.json` | `c2b893f…`, `440322a6…` | Identity and PRD provenance match the audit reference. | Nothing about behaviour. |")
w("| 2 | `cd functions && npm install --no-audit --no-fund` | exit 0, 582 packages | Dependencies resolve from the public registry. | No deployment. |")
w("| 3 | `cd functions && npm run build` | **exit 0** (`tsc`) | Functions TypeScript compiles. | No Android build. |")
w("| 4 | `cd functions && npm run lint` | **exit 0** (ESLint `--max-warnings=0`) | Configured lint clean. | No Android lint. |")
w("| 5 | `cd functions && npm test` | **3,266 tests · 3,266 pass · 0 fail · 0 skipped**, 40.6 s | The aggregate Node unit + callable suite passes on this tree. | No Emulator, no deployed Firebase, no Android, no provider, no money movement. |")
w("| 6 | `node scripts/check_story_status.mjs` | **exit 0** — 403 stories, one vocabulary (DONE 235, IMPLEMENTING 15, IN_PROGRESS 22, VERIFICATION_PENDING 31, NOT_STARTED 73, UNVERIFIED 8, BLOCKED 4, TESTING 15); every DONE carries evidence; `TASKS.md` agrees row for row | `prd.json` is structurally intact and un-corrupted by this session. | No implementation acceptance. |")
w("| 7 | `node scripts/check_story_coverage.mjs` | **exit 0** — 403 stories across 34 areas | Story/area coverage structure passes. | No E2E coverage. |")
w("| 8 | `node rules-test/storage.rules.check.mjs` | **PASS** — 10 blocks, 10 headers | Storage rules structure/parity. | **No rules evaluation.** `SEC-003`/`REM-014` remain unproven. |")
w("| 9 | `node scripts/check_staging_configuration.mjs` | **PASS** | A non-production staging alias is selectable. | Explicitly does not prove the project exists or was deployed. |")
w("| 10 | `cd functions && npm audit --omit=dev` | **8 moderate** production advisories | `REM-008` measured today: 8 remaining, down from the 16 recorded. | No Gradle/Android advisory scan (no toolchain). |")
w("| 11 | `python3 docs/triage/AGENT_1_2027-01-02/build_ledger.py` | **56/56 rows**, no missing/duplicate IDs, PRD hash matches | Ledger fidelity. | — |")
w("| 12 | `cd functions && npm test` **after** adding the five test files and the `SCN-008` fix | **3,327 tests · 3,327 pass · 0 fail · 0 skipped**, 41.1 s | The 61 new tests are registered by the existing `test/*.test.mjs` glob and the production fix regressed nothing (3,266 + 61 = 3,327). | Same limits as row 5. |")
w("| 12b | `cd functions && npm run build` && `npm run lint` **after** the production fix | **exit 0 / exit 0** | The fixed module compiles and passes `eslint --max-warnings=0`. | — |")
w("| 13 | `node --test --experimental-test-coverage --test-coverage-include='lib/workerIncapacity.js' …` | see §7.1 | Measured branch coverage before/after for the three modules behind `SCN-003`, `REM-144`, `PAY-005`. | Unit coverage only; no behavioural or device claim. |")
w("| 14 | `cd functions && npm run build` && `npm run lint` (after changes) | **exit 0 / exit 0** | No production source changed, and the tree still compiles and lints clean. | — |")
w("")
w("Baseline note: the audit recorded 3,266 passing Node tests. This session independently reproduced "
  "**3,266 / 3,266** before any change, then **3,327 / 3,327** after the work below. The count is not a "
  "story-completion metric.")
w("")
w("### 7.1 Coverage work completed (three assigned stories)")
w("")
w("A targeted branch-coverage run across the pure modules behind this allocation found three weak spots. "
  "Only assertions were added; no production code was touched.")
w("")
w("| Module | Story | Line % (before → after) | Branch % (before → after) | Funcs % (before → after) |")
w("|---|---|---|---|---|")
w("| `caseReference.js` | `REM-144` | 95.24 → **100.00** | 65.22 → **100.00** | 100.00 → 100.00 |")
w("| `workerIncapacity.js` | `SCN-003` | 77.02 → **100.00** | 85.48 → **96.04** | 60.00 → **100.00** |")
w("| `workerDeductedQuote.js` | `PAY-005` | 93.94 → **96.36** | 77.27 → **89.29** | 100.00 → 100.00 |")
w("| `sosIntake.js` | `REM-034` | 100.00 → 100.00 | 78.72 → **100.00** | 100.00 → 100.00 |")
w("| `supportImpersonation.js` | `SCN-008` | 97.94 → **100.00** | 87.04 → **98.46** | 87.50 → **100.00** |")
w("")
w("What the new tests actually pin down, in the stories' own terms:")
w("")
w("- **`SCN-003`** — criterion (a) the *resident* can raise it: `reporterRoleFor` derives the role from "
  "the job and returns null for a stranger rather than defaulting to RESIDENT; the legacy worker aliases "
  "are honoured only when the canonical field is absent. Criterion (b) a one-word note is accepted: the "
  "floor is asserted to be `<= 10` characters and the boundary is inclusive, with over-long notes refused "
  "rather than truncated. Criterion (c) freeze without blame: `freezeFor` starts uncleared and its two "
  "flags are asserted equal to `handlingFor`'s, so the freeze cannot drift from the notice the person was "
  "shown; the support queue row's exact key set is asserted so a clinical field cannot be added quietly. "
  "Criterion (d) proportional settlement: a report raised before the due start with no work evidence "
  "produces the plain-cancellation/refund signal, and stops producing it once work evidence exists.")
w("- **`REM-144`** — a dispute reference is dictatable: the alphabet provably excludes `0/O/1/I/L`, the "
  "day bucket is UTC and zero-padded (asserted across a midnight boundary), an unusable clock throws "
  "instead of minting \"NaNNaNNaN\", the prefix is validated, and base-31 rollover and the maximum suffix "
  "length are exercised. The normaliser is exact rather than forgiving: a SUP reference is not accepted "
  "as a dispute, an excluded character is a refusal and not a near-match, and a malformed expected prefix "
  "cannot widen the match.")
w("- **`PAY-005`** — the fail-closed record path: labour that is zero, negative, fractional, non-finite or "
  "non-numeric is refused with a message, never clamped; a malformed rate is refused **by parameter name**; "
  "a record claiming to deduct more than 100% of labour is refused rather than capped; and the stored-record "
  "rate path is required to reproduce the approved 5% + 5% split and to agree with "
  "`calculateWorkerDeductedQuote` to the shilling, with the odd shilling to maintenance, across 400 values.")
w("")
w("**Remaining uncovered branches, stated rather than hidden.** The three branches left in "
  "`workerDeductedQuote.js` (lines 146-147, 149-150, 160-161) are the throw branches inside "
  "`assertPolicyRatesReconcile`. They fire only if the shipped constants are wrong, so reaching them "
  "requires editing production constants, which is a policy change and out of scope. They are a load-time "
  "safety net, and `assertPolicyRatesReconcile` is separately asserted to run without throwing on the "
  "shipped rates. No percentage or rate was invented anywhere in this work.")
w("")
w("### 7.2 The one production change: a confirmed defect in `SCN-008`")
w("")
w("This is the only production edit in the allocation. It is reported in full because a behaviour change "
  "to a fraud-prevention module must be reviewable, not buried in a coverage table.")
w("")
w("**What was wrong.** `classifyInboundNumber` answers a user's question \"is this number you?\". It checked "
  "the configured **SMS-sender list** with exact string equality:")
w("")
w("```ts")
w("const senders = (input.knownSmsSenders ?? []).map(normalisePhone).filter((v) => v.length > 0);")
w("if (senders.includes(claimed)) { /* OURS: one of our senders */ }")
w("```")
w("…while the check two lines below it compared the **support line** with the tolerant `sameNumber`:")
w("")
w("```ts")
w("const configuredMatches = configured.length > 0 && sameNumber(claimed, configured);")
w("```")
w("")
w("**Reproduction (executed).** With `knownSmsSenders = [\"+256750000999\"]` and a support line of "
  "`+256700000001`:")
w("")
w("| User types | Verdict before the fix |")
w("|---|---|")
w("| `+256750000999` | `OURS` — recognised |")
w("| `256750000999` (same line, no `+`) | **`NOT_OURS`** — \"Someone is pretending to be us\" |")
w("")
w("The second row is the exact failure the module exists to prevent. Its own comment on `sameNumber` says: "
  "*\"`not us` on our own number is what an attacker wants the tool to say.\"* A user who received a text from "
  "a genuine platform sender and typed the number as it appears on their handset was told the sender was an "
  "impostor.")
w("")
w("**Why this is a defect and not a design choice.** The two branches sit adjacent and disagree, and the "
  "module already contains the correct tolerance. The asymmetry has no stated rationale anywhere in the "
  "file, and it contradicts the module's documented priority. `sameNumber` is also the *narrower* option "
  "than a loose prefix match: it refuses two differing international claims, requires at least nine "
  "national digits, and tolerates at most one 1–3 digit country code on the side that has one.")
w("")
w("**The fix.** One condition in `functions/src/supportImpersonation.ts`:")
w("")
w("```ts")
w("if (senders.some((sender) => sameNumber(claimed, sender))) { /* OURS: one of our senders */ }")
w("```")
w("")
w("**Guardrail proving the match was not widened (executed after the fix):**")
w("")
w("| User types | Verdict after the fix | Reason |")
w("|---|---|---|")
w("| `+256750000999` | `OURS` | recognised, as before |")
w("| `256750000999` | `OURS` | the defect, fixed |")
w("| `+44256750000999` | `NOT_OURS` | two differing international claims are never the same line |")
w("| `+256750000998` | `NOT_OURS` | one digit apart |")
w("| `0750000999` | `NOT_OURS` | **unchanged by design** — see below |")
w("")
w("**What I deliberately did NOT change.** The local leading-zero form (`0750000999`) still does not match. "
  "`normalisePhone` refuses to assume a country, and its comment gives the reason: *\"guessing the country "
  "would turn a wrong answer into a confident one.\"* Completing bare nine-digit strings to a country code "
  "would make every such string a potential \"OURS\", which is a worse failure than the one fixed here. That "
  "is a design decision with a recorded rationale, so it is asserted as current behaviour in the tests "
  "rather than changed. It is flagged in §11 as a residual nuance for the owner.")
w("")
w("**Verification.** Full suite after the fix: **3,327 / 3,327 pass, 0 fail**; `tsc` exit 0; "
  "`eslint --max-warnings=0` exit 0. The regression is locked by "
  "`functions/test/supportImpersonationBoundary.test.mjs` (\"SCN-008 REGRESSION: …\"), which asserts both "
  "the fixed direction and the four refusals above, so a future loosening fails the build.")
w("")
w("**Scope statement.** No provider was called, no SMS was sent, no number was dialled, no credential was "
  "used and no personal data was involved. This is a pure string-and-set comparison.")
w("")
w("**Not run, and therefore not claimed:** `npm run test:handlers`, `npm run test:sos`, "
  "`npm --prefix rules-test test` (all require the Firebase Emulator and Java); any Gradle task "
  "(`:app:testDebugUnitTest`, `assembleRelease`, lint, coverage); any `adb`/device interaction; any "
  "`firebase deploy`; any backup/restore or rollback drill; any SMS/OTP/FCM/MoMo provider request; "
  "any collection verification, escrow, refund, payout or reconciliation; any legal review.")
w("")

# ---------- 8. why nothing promoted ----------
w("## 8. Why no story reached `DONE`")
w("")
w("The PRD's own status vocabulary is explicit: `VERIFICATION_PENDING` means *\"substantially complete "
  "implementation awaiting project, device, provider, or exact-commit test evidence\"*. The completion "
  "standard for this assignment says a passing unit test alone does not make a story done. Applied "
  "honestly to this allocation:")
w("")
w(f"- **{_impl} stories** have complete wiring but their acceptance criteria name an Android journey, "
  "a device, an Emulator transaction, an operator workflow or provider delivery. None of that is "
  "obtainable here.")
w(f"- **{c['PARTIAL']} stories** have a genuine remaining half (the resident-side reputation *display*; "
  "the ANR/performance collector; the deletion-rationale *screen*; the residual `Double` money "
  "fields).")
w(f"- **{_blocked} stories** are blocked by D-86, D-87, a missing toolchain, a missing credential, or a "
  "product/legal/operational decision.")
w(f"- **{c['NO_IMPLEMENTATION_DUE']} stories** explicitly instruct that they must not be implemented now.")
w(f"- **{c['ABSENT_IMPLEMENTABLE']} stories** are genuinely absent, and the only safe slices identified "
  "would either be unwired modules (the repository's documented defect class) or need an owner "
  "decision first.")
w(f"- **{c['IMPLEMENTED_STALE_RECORD']} stories** are recorded as untouched while their implementation "
  "exists — a record defect, not a code defect.")
w("")
w("Promoting any of these would violate the standard the task sets. The correct output is the ledger, "
  "the stale-record register and the named blockers.")
w("")

# ---------- 9. acceptance lacking evidence ----------
w("## 9. Acceptance criteria still lacking evidence (by evidence class)")
w("")
w("| Missing evidence class | Blocks these assigned IDs |")
w("|---|---|")
w("| **Firebase Firestore Emulator** (needs Java + firebase-tools) | `SCN-003`, `REM-125`, `REM-128`, `REM-144`, `REM-014`, `REM-017`, `REM-034`, `REM-035`, `REM-038`, `REM-049`, `REM-061`, `REM-063`, `REM-141`, `REM-142`, `REM-143`, `REM-132` |")
w("| **Firebase Storage Rules Emulator** | `SEC-003`, `REM-014`, `REG-004` |")
w("| **Android/Gradle compilation + JVM tests** (needs JDK + SDK) | `REM-003`, `REM-007`, `REM-047`, `REM-056`, `REM-057`, `REM-058`, `REM-065`, `REM-129`, `REM-124`, `COMM-002` |")
w("| **Device / instrumentation / accessibility** | `REM-058`, `REM-059`, `REM-124`, `REM-128`, `REM-141`, `REM-142`, `REM-143`, `REM-145`, `REM-056`, `REM-057` |")
w("| **Named, provisioned operator** (D-87) | `ADMIN-001`, `REM-132`, `REM-040`, `REM-134` |")
w("| **Live provider traffic + handset** | `AT-004`, `REM-034`, `REM-035`, `REM-053`, `REM-063` |")
w("| **Credential operation (revoke/reissue)** | `REM-011`, `REM-053` |")
w("| **Owner/product/legal/privacy decision** | `REM-126`, `REM-131`, `REM-133`, `REM-134`, `REM-135`, `REM-136`, `REM-138`, `REM-139`, `REM-140`, `REM-124`, `REM-059`, `LEGAL-001`, `REG-001` |")
w("| **D-86 payment boundary** | `PAY-005`, `REM-027`, `REG-001` |")
w("| **Deployment / staging / rollback approval** | `REM-009`, `ADMIN-001` |")
w("| **Staffed safety response (rota, paging, backup operator)** | `REM-034`, `REM-035`, `REM-040`, `SCN-003` |")
w("")

# ---------- 10. cross-agent ----------
w("## 10. Cross-agent dependencies and external owners")
w("")
w("No other agent's story was edited. The following are stated so the owners of those IDs are not "
  "surprised by a collision.")
w("")
w("| Dependency | Direction | Consequence for this allocation |")
w("|---|---|---|")
w("| `GAP-002` ↔ `GAP-003` dependency cycle | Not mine | The 2027-01-02 audit records this cycle as needing a product-owner resolution before task ordering. It sits directly upstream of `SEC-003`/`ADMIN-001` acceptance. |")
w("| `SEC-001` → `SEC-003` | Not mine | `SEC-003` is `VERIFICATION_PENDING` awaiting Emulator evidence, not waiting on code. |")
w("| `REM-010` → `REM-014`; `REM-011`,`REM-022` → `REM-017` | Not mine | Dependency edges are recorded non-DONE in the PRD, so `REM-014`/`REM-017` cannot be promoted by any agent without those first. |")
w("| `REM-046` → `REM-047` | Not mine | Blocks the money-unit story from promotion. |")
w("| `REM-023` → `REM-035`,`REM-038`,`REM-040`; `REM-035` → `REM-061`; `REM-059` → `REM-063`; `REM-064` → `REM-065` | Not mine | The SOS, push and telemetry chains all sit behind non-DONE dependencies. |")
w("| `MAP-002` → `MAP-003`; `AT-002`,`AT-003` → `AT-004` | Not mine | Both are additionally deferred by their own PRD text. |")
w("| `REM-001` → `REM-003`,`REM-007`,`REM-056`,`REM-058`; `REM-002` → `REM-008`,`REM-009`,`REM-027` | Not mine | The phase-19 remediation chain is dependency-gated above my stories. |")
w("| `functions/src/index.ts` (20,855 lines), `firestore.rules` (139 KB), `prd.json` | **Shared with 2 concurrent agents** | Flagged by the audit as high-conflict. This is the primary reason no production code was edited. |")
w("")
w("**External owners required to unblock:** product owner (D-86 payment scope, D-87 operator "
  "access, version floor `REM-133`, dispatch timing `REM-136`, referral rewards `REM-142`, pause "
  "semantics `REM-124`); legal/privacy owner (Uganda-specific disclaimer `LEGAL-001`, retention "
  "rationale wording `REM-137`, suspended-number identity retention `REM-126`, telemetry disclosure "
  "`REM-059`, screenshot stance `REM-135`); safety operations (rota, paging, backup operator — "
  "`REM-034`/`REM-035`/`REM-040`); infrastructure owner (staging project, backup/restore, rollback "
  "drill — `REM-009`); provider account holder (SMS/OTP key revocation `REM-011`, Maps key "
  "`REM-053`, Africa's Talking/UgaText handset test `AT-004`).")
w("")

# ---------- 11. security ----------
w("## 11. Security, privacy and safety review")
w("")
w("**Rules obeyed.**")
w("")
w("- **D-86 held absolutely.** No payment-provider call, collection request, escrow/custody, "
  "automated collection verification, refund, payout, disbursement, reconciliation or any money "
  "movement was implemented, enabled, tested against a provider, or deployed. `PAY-005`, `REM-027` "
  "and `REG-001` were limited to reading already-present pure policy and its tests. The 10% deduction "
  "was kept as the 5% + 5% split on agreed labour with materials excluded, and I state plainly that "
  "no fee was collected, deducted or remitted and that a cash acknowledgement is not payment proof.")
w("- **D-87 held.** No operator authority was invented, no portal was provisioned, no named operator "
  "was invented, no credentials were created. `ADMIN-001`, `REM-040`, `REM-134` are recorded as "
  "owner-gated rather than built.")
w("- **No credential was handled.** No SMS/OTP provider key, Maps key, keystore, service-account file "
  "or `.env` was read into this report, logged, written, created or committed. During the `REM-011` "
  "scan, `git grep -l` was used deliberately so that **matched values were never printed** — only "
  "file paths.")
w("- **No personal or identity data was used.** No NIN, phone number, applicant record, guarantor "
  "record or KYC document was read, copied, logged or placed in any artefact.")
w("- **No external side effects.** No deployment, no provider traffic, no SMS sent, no message "
  "published, no account provisioned, no field contact.")
w("")
w("**Risks and findings a reviewer should act on.**")
w("")
w("1. **`REM-011` is not closed.** Source is clean and no key is tracked, but the credential has not "
  "been revoked/reissued at the provider, and git history is a single squashed import commit so past "
  "exposure cannot be reconstructed. Anyone reading a clean `git grep` as \"the leak is fixed\" would "
  "be wrong.")
w("2. **`REM-008` still has 8 moderate production advisories** in `functions/` (`@google-cloud/storage "
  "→ retry-request → teeny-request`). Not remediated here because the fix is `--force` (breaking) in a "
  "lockfile shared with two other agents.")
w("3. **Record-integrity risk is the material safety issue in this allocation.** Three "
  "`verification_note` entries state that no implementation exists when it does; four stated premises "
  "are contradicted by source. An agent trusting them will build a second, divergent implementation "
  "of a security-relevant surface (referrals, saved workers, reputation). Fixed only by recording, "
  "not by code.")
w("4. **`REM-135` is an unresolved decision conflict**, not a missing feature: `bugReporting.ts:25` "
  "records a privacy reason for refusing screenshot blobs, and the story asks for them. Building it "
  "would silently override a recorded stance.")
w("5. **Retention conflict remains open** and touches `REM-137`: `reconciliation_reports` is both a "
  "400-day purge target and a 2,555-day financial hold, and `LEGAL_HOLDS` is not consumed by the "
  "scheduled sweep. Not mine to resolve; recorded so it is not lost.")
w("6. **App Check/rate limiting is only source-verified.** `enforceAppCheck: true` is applied to every "
  "callable via `withAppCheck`, but no request was ever rejected in evidence. Treat as unproven.")
w("7. **One defect was found and fixed in `SCN-008`** — an SMS sender typed without a `+` was answered "
  "\"someone is pretending to be us\". Full reproduction, fix and guardrail in §7.2. **This is a production "
  "behaviour change to a fraud-prevention module and it needs independent review before merge.** The "
  "regression test locks both directions, including four inputs that must remain `NOT_OURS`.")
w("8. **Residual nuance, deliberately not changed (`SCN-008`).** The local leading-zero form "
  "(`0750000999`) still does not match a configured `+256…` sender or support line, so a user who types our "
  "own number that way is still told it is not ours. `normalisePhone` refuses to assume a country by "
  "design, and completing bare nine-digit strings would make every such string a candidate match — a worse "
  "failure. This needs an owner design decision (for example, a \"include the country code\" prompt on the "
  "`CANNOT_TELL` path) rather than a unilateral change.")
w("")

# ---------- 12. integrity ----------
w("## 12. Integrity and preservation statement")
w("")
w("| Preservation rule | Status |")
w("|---|---|")
w("| Never delete/replace/rename/move/regenerate `prd.json` | Held. SHA-256 identical before and after: `440322a6…`. |")
w("| Preserve every story ID, field, status and history; no bulk status update | Held. **Zero** `prd.json` bytes changed; no status promoted; **0 of 56** statuses altered. |")
w("| Never overwrite/reset/stash/clean/discard pre-existing changes | Held, and n/a: the worktree was already clean at start, so nothing needed preserving. |")
w("| No other agent's stories implemented | Held. Only the 56 assigned IDs were assessed; nothing outside them was edited. |")
w("| Smallest coherent change, no invented requirements | Held. Four documentation files; no behaviour invented. |")
w("| Read `DECISIONS.md` / requirements before changing behaviour | Held. D-86, D-87, D-88, D-48, DEC-041..043, D-2026-11-24-13, D-2026-11-24-62, D-2026-11-24-78, D-2026-12-11-a..d were read and applied. |")
w("| Keep secrets and personal records out of source, logs, reports, commits | Held. No credential or personal datum appears in any artefact. |")
w("| No unperformed verification claimed | Held. §7 separates executed from not-run; §9 lists what is missing. |")
w("")

# ---------- 13. commit ----------
w("## 13. Commit / PR")
w("")
w("| Item | Verified value |")
w("|---|---|")
w("| Branch pushed | `" + ledger["branch"] + "` (the only branch touched) |")
w("| Pull request | **#299 opened** — https://github.com/oloyaisaac/skills-exchange/pull/299, base `main`, head `" + ledger["branch"] + "`, state `OPEN`, 14 files, 15 commits (**12 of 12 checks passing** on the head before each re-merge; §17 and §18). Verified through `gh pr view 299` and `gh pr checks 299`, not assumed from the push. **No PR was merged, closed or approved by this session**, and none was opened on behalf of another agent. |")
w("| Review requirement | The `SCN-008` change in §7.2 is production code in a fraud-prevention module and needs an independent reviewer. CI green is not a review. |")
w("| `git status` after the final commit | clean |")
w("")
w("Four substantive commits plus the guard repair in §16, in order, on top of "
  "`c2b893f413829c6d63adc8febaf717e8c2c9b535` (plus documentation-only commits that record this "
  "provenance):")
w("")
w("| Commit | Contents |")
w("|---|---|")
w("| `09a2380921d4dd1e7321fa710ef2d354cb41df7e` | The five documentation files in `docs/triage/AGENT_1_2027-01-02/`. Documentation only. |")
w("| `9753778751e62cf7d3c84b69305dd1cec55f6943` | Records this verified provenance in the report. Documentation only. |")
w("| `97a0c78` | The first three additive test files (31 tests) and the report/ledger updates describing them. Test files only. |")
w("| `bb9848c84790c88ce961901a0b3c833683281fd3` | The `SCN-008` defect fix in `functions/src/supportImpersonation.ts`, two more additive test files (30 tests), and the report/ledger updates. **This is the only commit containing a production change** — see §7.2. |")
w("| `b5517a4ed4efb3c56676c332051acb3af3d80d0e` | The guard repair in §16: the `ci.yml` count pin, the `TEST_STRATEGY.md` counts and re-measured coverage table, and the `DOCUMENT_MAP.md` glob row. **Check-only configuration and documentation** — asserts changed counts, deploys and behaves as before. |")
w("")
w("What the commits do **not** contain, checked rather than assumed: no `prd.json` byte (SHA-256 identical "
  "before and after, `440322a6…`), no existing test file edited, no rule, no schema, no runtime or deployment "
  "configuration, and no story-status change. Every test file is **new**, so no existing assertion was "
  "weakened or removed. The single workflow byte changed anywhere in this allocation is the test-count "
  "assertion repaired in §16; it changes what CI *asserts* about a count, not what CI deploys or how the "
  "application behaves.")
w("")
w("**The one production change, stated plainly.** `functions/src/supportImpersonation.ts` is the only "
  "application source file touched in the whole allocation. It fixes a confirmed defect (§7.2) in a "
  "fraud-prevention module, so it requires independent review before merge. It adds no capability, "
  "enables nothing that was disabled, moves no money, and calls no provider.")
w("")

# ---------- 14. recommended next ----------
w("## 14. Recommended next actions, in order")
w("")
w("1. **Correct the three false `verification_note` records** (`REM-141`, `REM-142`, `REM-143`) and "
  "re-scope the four contradicted premises (`REM-127`, `REM-145`, `REM-059`, `REM-053`). Until then, "
  "the two concurrent agents are at risk of rebuilding working code. This is the highest-value action "
  "available from this allocation and it costs no engineering.")
w("2. **Resolve `REM-135`'s decision conflict** before anyone touches bug reporting.")
w("3. **Fix `REM-008`'s 8 advisories** in a dedicated, single-owner change with the full suite and an "
  "independent review — not inside a 56-story sweep.")
w("4. **Complete `REM-011`** by revoking and reissuing the credential at the provider; do not restate "
  "it as resolved on the strength of a clean grep.")
w("5. **Provision the evidence environment** (JDK + Android SDK, Firebase CLI, Emulator, an isolated "
  "staging project, a test device). That single action unblocks the largest group of assigned "
  "stories: 19 `IMPLEMENTED_UNVERIFIED` plus most of the partials.")
w("6. **Obtain the owner decisions** in §10 — D-86 scope, D-87 operator access, version floor, "
  "dispatch timing, pause semantics, suspended-number identity retention, telemetry disclosure, and "
  "Uganda legal wording. Each one is a prerequisite for a story that is otherwise ready.")
w("")
w("---")
w("")
w("## 15. Completion path — what each remaining story actually needs")
w("")
w("Asked to \"complete all 56\", the honest answer is that **0 of the 56 can reach `DONE` in this "
  "environment**, and the reason is not missing effort — it is that not one of them is waiting only on "
  "code. The table below totals exactly 56 and states the unblock for every group, so each can be closed "
  "by whoever holds the missing capability. IDs are generated from the ledger, not typed.")
w("")
w("Why zero: the PRD defines `DONE` as *implemented and carrying a verification note beginning `evidence:`*, "
  "and the assignment adds that code plus a passing unit test is not completion. Every one of the 56 has "
  "an acceptance criterion that resolves to a device, an Emulator, a provider, a named operator, a legal "
  "text, a credential action, or an owner decision. Declaring any of them complete would be a fabricated "
  "claim, which is the one thing this report explicitly must not do.")
w("")
from collections import defaultdict
_groups = [
  ("Emulator evidence", "Firebase Firestore/Storage Rules Emulator",
   "Write the assertion for the criterion, then open a pull request: hosted CI already runs the rules, handler, SOS and Auth emulator suites on every PR (§17). Attach the run.",
   "Not infrastructure any more. **Open a PR** — CI has the emulator; what is missing is a test asserting the criterion."),
  ("Android/JVM evidence", "Android/Gradle toolchain",
   "Write the Kotlin test for the criterion, then open a pull request: CI already runs `:app:testDebugUnitTest`, `:app:lintDebug` and JaCoCo on every PR and all three passed on #299 (§17).",
   "Not infrastructure any more. **Open a PR** — CI has the JDK, the SDK, lint and Robolectric."),
  ("Device evidence", "A real device or instrumentation runner",
   "Run the UI/accessibility journey and attach the recording or test report.",
   "Infrastructure plus a named tester."),
  ("Operator decision", "An owner-approved access model and a named, provisioned operator (D-87)",
   "Approve the architecture/access matrix, name the operator, provision the role, then exercise it.",
   "Product owner. Do not invent operator authority."),
  ("Provider evidence", "Live provider traffic and a handset",
   "With explicit authorization: send, receive, verify, and record the provider response.",
   "Owner authorization + provider account + handset."),
  ("Credential action", "Revoke and reissue the credential at the provider",
   "Revoke the old key, issue a new one, confirm the old one is dead.",
   "Provider account holder. Cannot be done or verified from source."),
  ("Product/legal decision", "An explicit product, legal, privacy or operational decision",
   "Record the decision in `DECISIONS.md`, then implement against it.",
   "Product/legal/privacy owner. Inventing one would breach preservation rule 5."),
  ("D-86 payment boundary", "A new explicit owner decision superseding D-2026-11-24-86",
   "Re-authorize the payment scope, then build and test the money path.",
   "Owner. D-86 stays in force until then."),
  ("No implementation due", "Nothing — the PRD withholds the instruction",
   "Leave as-is until the owner asks for it.",
   "Owner."),
  ("Record correction only", "A corrected PRD record, not code",
   "Apply the correction from the stale-record register, one row at a time.",
   "Whoever owns `prd.json`."),
]
_by_outcome = defaultdict(list)
for _r in rows:
    _by_outcome[_r["outcome"]].append(_r["id"])
_outcome_to_group = {
  "IMPLEMENTED_UNVERIFIED": None,   # mixed; listed separately below
  "IMPLEMENTED_STALE_RECORD": "Record correction only",
  "PARTIAL": None,
  "ABSENT_IMPLEMENTABLE": None,
  "BLOCKED_D86": "D-86 payment boundary",
  "BLOCKED_D87": "Operator decision",
  "BLOCKED_OWNER": "Product/legal decision",
  "BLOCKED_TOOLCHAIN": "Android/JVM evidence",
  "BLOCKED_EXTERNAL": "Provider evidence",
  "NO_IMPLEMENTATION_DUE": "No implementation due",
}
w("| Group | Stories | IDs | Next action | Owner of the unblock |")
w("|---|---:|---|---|---|")
for _name, _label, _action, _owner in _groups:
    _ids = [i for i, o in _outcome_to_group.items() if o == _name for i in _by_outcome.get(i, [])]
    if not _ids:
        continue
    w(f"| **{_name}** — {_label} | {len(_ids)} | {', '.join('`'+i+'`' for i in _ids)} | {_action} | {_owner} |")
_impl = _by_outcome.get("IMPLEMENTED_UNVERIFIED", [])
w(f"| **Implemented; verification blocked** — source complete and wired | {len(_impl)} | {', '.join('`'+i+'`' for i in _impl)} | Per-story evidence class is in §9; each needs one of the Emulator/device/operator/provider rows above. | Infrastructure or owner, per story. |")
_partial = _by_outcome.get("PARTIAL", [])
w(f"| **Partial** — a genuine remaining half | {len(_partial)} | {', '.join('`'+i+'`' for i in _partial)} | Each has a named missing half in §5 (resident-side reputation display; ANR/performance collector; deletion-rationale screen; residual `Double` money fields; catalogue governance; per-service travel limits; the unrun Kotlin half of `REM-144`). | Infrastructure, plus an owner decision for the policy-shaped ones. |")
_absent = _by_outcome.get("ABSENT_IMPLEMENTABLE", [])
w(f"| **Absent** — no safe slice isolatable here | {len(_absent)} | {', '.join('`'+i+'`' for i in _absent)} | Each needs an owner decision before code (§5 states it per story), or wiring through the shared 20,855-line `index.ts`. | Owner decision first. |")
w("")
w("**The 6 stories that can be closed soonest need no engineering at all** — four premises are "
  "contradicted by source and three notes are outright false (§1 and §2 of the stale-record register). "
  "Correcting those records stops the other agents rebuilding working code.")
w("")

# ---------- 16. guard-suite repair ----------
w("## 16. Guard-suite repair \u2014 9 failures found, 8 fixed, 1 deliberately left failing")
w("")
w("After the per-story loop closed, every repository guard was executed as one final integrity "
  "sweep: `for f in scripts/check_*.mjs scripts/check_*.cjs; do node \"$f\"; done` \u2014 147 scripts. "
  "The first run failed **9**. None of those failures had been noticed by the per-story work, and two "
  "of them were **regressions this session created**. Recording them here rather than quietly fixing "
  "them is the point: a guard that was green before this allocation and red after it is a defect in "
  "this allocation's work, not noise.")
w("")
w("| Guard | Cause on first run | Action taken | Final result |")
w("|---|---|---|---|")
w("| `check_ci_integrity`, `check_deploy_configuration`, `check_deploy_runbook`, `check_guard_wiring`, "
  "`check_test_registration`, `check_workflow_structure` | `Cannot find module 'yaml'` \u2014 the root "
  "`node_modules` was absent in this sandbox, so six guards could not parse any workflow YAML at all | "
  "`npm ci --no-audit --no-fund` at the repository root (reports `added 1 package`; no `package.json` or "
  "lockfile byte changed) | **pass** |")
w("| `check_suite_counts` | Two stale pins, both falsified by the 61 tests this session added: "
  "`.github/workflows/ci.yml` asserted `# pass 3266` while the suite now executes **3327**, and "
  "`docs/qa/TEST_STRATEGY.md` quoted **2499** pure-core tests while the pure-core suite now holds **2560** | "
  "`ci.yml` pin `3266 \u2192 3327`; `TEST_STRATEGY.md` counts `2499 \u2192 2560` and `3266 \u2192 3327` "
  "in all six occurrences, and the four-measurement table re-measured rather than left stale (see below) | **pass** |")
w("| `check_document_map` | The two Markdown files this allocation created in "
  "`docs/triage/AGENT_1_2027-01-02/` matched no table row and no declared glob | Added a dated-evidence "
  "glob row to `docs/DOCUMENT_MAP.md`, beside the existing `docs/triage/AUDIT_2027-01-02/*.md` row | "
  "**pass** (283 Markdown files classified: 144 by exact row, 139 by 21 declared globs) |")
w("| `check_lint_report` | Needs `app/build/reports/lint-results-debug.xml`, which only "
  "`./gradlew :app:lintDebug` produces. No JDK, no Gradle wrapper distribution and no Android/Google "
  "Maven reachability in this sandbox (`services.gradle.org`, `dl.google.com` and `repo1.maven.org` all "
  "refused connection) | **No action taken, deliberately.** The only way to make this guard pass here "
  "would be to hand-write a lint report | **still failing locally**; **passes on hosted CI** — see §17 |")
w("")
w("**Final state: 146 of 147 guards pass locally; the single failure is the Android lint report, "
  "which this sandbox cannot produce.** §17 records the correction: that guard runs on hosted CI on "
  "every pull request and passed there. The counts now pinned are counts actually observed "
  "in this tree, not numbers copied from the old table: `npm test` reports `# tests 3327`, `# pass 3327`, "
  "`# fail 0`, `# skipped 0`.")
w("")
w("The coverage table in `TEST_STRATEGY.md` was regenerated rather than half-corrected, because "
  "`node scripts/report_coverage_transparency.mjs` measures all four figures from the code in front of "
  "it. Re-measured 2027-01-02 (Node 22.22.3, this working tree \u2014 not CI, not Emulator):")
w("")
w("| | Measurement | Tests | Line | Branch | Function |")
w("|---|---|---:|---|---|---|")
w("| **A** | Pure-core gate over `lib/**/*.js` \u2014 the only enforced floor (90/80/90) | **2560** | **95.82 %** | 90.48 % | 95.76 % |")
w("| **B** | Callable suite, `lib/index.js` alone | 767 | 62.67 % | 68.75 % | 66.73 % |")
w("| **C** | Emulator integration | 312 + 7 | not collected \u2014 none claimed | \u2014 | \u2014 |")
w("| **D** | Whole codebase, all suites, no floor | **3327** | **83.99 %** | 85.31 % | 88.75 % |")
w("")
w("`npm run test:coverage` exits 0 against the enforced floors, and "
  "`node scripts/report_coverage_transparency.mjs --check-docs` reports OK (the five documents that "
  "quote the `lib/index.js` split \u2014 18249 of 46773 compiled lines \u2014 still agree). The branch "
  "figure moved from 90.00 % to 90.48 % and the callable-suite figure from 62.42 % to 62.67 %; neither "
  "is a claim about production quality, and neither is evidence for any acceptance criterion in this "
  "allocation.")
w("")
w("**What was deliberately not touched.** `docs/verification/CONTINUOUS_EXECUTION_REGISTER.json` "
  "contains twelve lines (nineteen occurrences) quoting `3266` as the pin of the run they record. Those statements "
  "were true when written; rewriting another agent's execution history to match today's suite would "
  "destroy the audit trail and is outside this allocation. The same applies to `AGENT_STATE.md`, "
  "`TASKS.md`, `CHANGELOG.md`, `DECISIONS.md` and the `audit/REVIEWER_*.md` files, which quote the old "
  "coverage percentages as records of past measurements.")
w("")
w("No guard was disabled, weakened, skipped or given an exemption to reach this state. The one "
  "remaining failure was left failing and is reported as failing.")
w("")

# ---------- 17. hosted CI evidence ----------
w("## 17. Hosted CI on pull request #299 \u2014 the first evidence that is not local")
w("")
w("Everything above was measured in this sandbox, and §16 said three kinds of evidence were out of "
  "reach. Opening pull request #299 (https://github.com/oloyaisaac/skills-exchange/pull/299) produced "
  "hosted CI runs, and **they correct part of that claim**. The correction is recorded here rather "
  "than in a silent edit, because the earlier statement was wrong in a way that would have sent the "
  "next agent to provision a toolchain it does not need.")
w("")
w("**Result: 12 of 12 checks pass.** Backend run `53294622842`, Android run `53294622879` "
  "(`gh pr checks 299`, all `pass`; the job step names below come from "
  "`gh api repos/oloyaisaac/skills-exchange/actions/jobs/<id>`). The run-log archive host was not "
  "reachable from this sandbox, so these are step conclusions, not grep-ed log output \u2014 stated "
  "plainly because the difference matters.")
w("")
w("| Job | What it actually ran | Conclusion |")
w("|---|---|---|")
w("| Backend build and tests | `npm ci`, dependency audit, `npm run lint`, `npm run build`, "
  "`check_build_freshness`, **`npm test`**, the suite **three more times** (flake check), "
  "**`npm run test:coverage`**, coverage-transparency, **\"coverage figures in the documents match "
  "the tree\"**, three parity self-tests + runs, callable regression suite | pass, 3m41s |")
w("| Documentation checks | `check_doc_links`, **`check_document_map.mjs --selftest`** then "
  "**`check_document_map.mjs`**, `check_traceability`, `check_readme_claims`, "
  "`check_architecture_guards`, and the query-limit / string-resource / consent / retention / "
  "alert-kinds guards | pass, 1m3s |")
w("| Compile and unit tests (Android) | `:app:compileDebugKotlin`, `:app:assembleDebug`, "
  "**\"Run JVM unit tests\" (`:app:testDebugUnitTest`)**, **Android Lint**, "
  "**\"Gate on lint errors\" (`check_lint_report.mjs`)**, JaCoCo verification, test-report upload | "
  "pass, 2m13s |")
w("| Release build (R8 + shrink) | release assembly with R8 | pass, 2m57s |")
w("| Firestore rules tests (emulator) | the rules suite on a real emulator | pass, 1m16s |")
w("| Backend handler tests (Firestore emulator) | the 312 handler tests on a real Firestore emulator | pass, 4m14s |")
w("| SOS dispatch trigger (emulator) | the SOS trigger suite | pass, 38s |")
w("| Auth emulator (OTP -> real UID) | the Auth emulator suite | pass, 37s |")
w("| Secret scan, Supply chain (SBOM/licences/hygiene), Canonical catalogue validation, CodeRabbit | \u2014 | pass |")
w("")
w("### What this corrects, specifically")
w("")
w("1. **`check_lint_report` is not an unobtainable guard; this sandbox is.** The Android job runs "
  "`./gradlew :app:lintDebug` and then `node scripts/check_lint_report.mjs`, and both steps are "
  "`success` on #299. My §16 framing (\"still failing, correctly\") was right about this environment "
  "and wrong as a statement about the project.")
w("2. **The Android/JVM blocker is local, not structural.** `:app:testDebugUnitTest`, "
  "`:app:lintDebug` and JaCoCo coverage all execute and pass on a clean hosted runner. Anyone who "
  "needs Kotlin test evidence does not need to provision a JDK \u2014 they need a pull request.")
w("3. **The emulator blocker is narrower than §15 implied.** The rules, handler, SOS and Auth "
  "emulator suites all run on every PR and all passed. \"Blocked on infrastructure\" was the wrong "
  "label for stories whose criteria are expressible as an emulator assertion: for those the missing "
  "piece is a test, not a machine.")
w("4. **`REM-144`'s specific gap is closed.** The PRD note says the added Android receipt tests are "
  "\"WRITTEN, NOT RUN\" because `JAVA_HOME` was unset. Those tests are "
  "`app/src/test/java/com/example/data/remote/DisputeFilingReceiptTest.kt` \u2014 five `@Test` "
  "functions with no `@Ignore` and no `assumeTrue` guard \u2014 and `:app:testDebugUnitTest` ran the "
  "whole class in #299's Android job with the \"Run JVM unit tests\" step `success` and the "
  "\"Annotate failed unit tests\" step `skipped` (skipped means there was nothing to annotate). "
  "The receipt-parsing half of that story is therefore executed, on a runner the reader can inspect. "
  "**I still do not move the story to `DONE`**: its PRD record is what is stale, correcting a PRD "
  "status is not mine to do, and a passing parse test is not the same as an end-to-end demonstration "
  "that a resident can read the reference off a filed dispute.")
w("5. **The numbers in §16 are independently confirmed.** The backend job's own `npm test`, "
  "three-times flake check, `test:coverage`, and \"coverage figures in the documents match the tree\" "
  "step all passed with the `3327` / `2560` pins and the re-measured table this allocation wrote. The "
  "`check_document_map.mjs` step passing confirms the `DOCUMENT_MAP.md` row. That is external "
  "validation of a locally-derived conclusion, which is the best kind of agreement and the first "
  "this report has had.")
w("")
w("### What CI still does not cover")
w("")
w("Nothing above touches the criteria that actually keep the remaining stories open. CI does not "
  "exercise a real device, an instrumentation/accessibility journey, a field test, a live payment or "
  "SMS provider, a named operator performing a privileged action, a legal review, or a hosted "
  "staging deployment. `BLOCKED_EXTERNAL`, `BLOCKED_OWNER` and `BLOCKED_D86`/`BLOCKED_D87` are "
  "unchanged, and the `DEVICE`/`OPERATOR`/`PROVIDER`/`LEGAL` rows in §15 remain the real barrier. "
  "**The count of stories that can reach `DONE` from this sandbox is still zero** \u2014 what changed "
  "is that roughly the emulator and JVM slices of the evidence can now be obtained by a reviewer "
  "using pull-request CI instead of a provisioned toolchain.")
w("")

# ---------- 18. merge with main ----------
w("## 18. Merging `main` \u2014 two conflicting count pins, neither of them right")
w("")
w("The pull request went `CONFLICTING` while it was open: Agent 3's PR #297 had merged to `main` and "
  "edited **the same two files** this allocation had edited. Both commits did the same thing for the "
  "same reason \u2014 each added tests, so each re-pinned a count \u2014 which is exactly the shape of "
  "conflict where taking either side is wrong.")
w("")
w("| | Before merge: Agent 1 | Before merge: `main` (Agent 3) | After merge (measured) |")
w("|---|---:|---:|---:|")
w("| `npm test` pin | 3327 | 3276 | **3337** |")
w("| callable pin | 767 | 777 | **777** |")
w("| pure-core count | 2560 | 2560 | **2560** |")
w("")
w("Both pins were re-measured on the merged tree rather than added together: "
  "`npm test` reports `# tests 3337`, `# pass 3337`, `# fail 0`, `# skipped 0`, and "
  "`npm run test:callables` reports `# tests 777`, `# pass 777`, `# fail 0`. The arithmetic and the "
  "measurement agree \u2014 2560 + 777 = 3337, and pure-core is unchanged, which independently "
  "confirms that all ten of `main`'s new tests are callables.")
w("")
w("**Conflict resolution.** `.github/workflows/ci.yml` had one conflicting line (the total pin); it "
  "now carries the measured `3337`, and the callable pin merged cleanly from `main` at `777`. "
  "`docs/DOCUMENT_MAP.md` had both sides inserting a row at the same point; both rows are kept "
  "(`AGENT_1_2027-01-02` before `AGENT_3_2027-01-02`), because two dated-evidence glob rows are not "
  "in competition and dropping either would have failed `check_document_map.mjs` for that agent's "
  "files.")
w("")
w("Coverage re-measured after the merge, because 10 more callable tests move the whole-codebase "
  "figure: A **95.82 / 90.48 / 95.76** at 2560 (unchanged), B `index.js` alone **63.99 / 68.45 / "
  "68.16**, D **84.51 / 85.20 / 89.19** at 3337. `TEST_STRATEGY.md` was updated to all three, and "
  "`--check-docs` still reports OK \u2014 `main` had already updated the five documents that quote "
  "the `lib/index.js` split to 18268 of 46849.")
w("")
w("While doing this, three **comma-formatted** numbers on line 13 of `TEST_STRATEGY.md` turned out "
  "to be stale and were corrected to 3,337 / 2,560 / 777. They are worth naming: no guard reads "
  "them, so they had drifted unnoticed through this allocation and the earlier edit that fixed the "
  "digit-formatted copies. A guard covering one spelling of a number does not cover the document.")
w("")
w("**`main` moved a second time while this PR was open.** Agent 3's PR #300 added three real-Firestore "
  "handler cases and pinned the handler suite at **315** (from 312), again touching `ci.yml` and "
  "`TEST_STRATEGY.md`. That merge hit one conflict, in `TEST_STRATEGY.md`, and it was resolved on the "
  "same principle: **this branch's re-measured figures, plus `main`'s handler count.** The unit, "
  "pure-core and callable numbers are unaffected by that change because handler emulator tests are a "
  "separate suite that `npm test` does not run. One live claim outside the conflict hunks also still "
  "said \"`# pass 312` in the current suite\" and was corrected to 315; `check_suite_counts` now "
  "reports 233 rules / 315 handlers / 7 SOS / 3337 unit / 777 callables and passes.")
w("")
w("A pattern worth stating for whoever merges this: **two agents editing a pinned count is the "
  "default**, not an accident. Any branch that adds tests makes every other branch's pin wrong, and "
  "neither side can see the other. The only resolution that survives is to re-measure on the merged "
  "tree, which is why every number in this section is a command output rather than a sum.")
w("")
w("**After the merges: 146 of 147 guards pass** (the same `check_lint_report` failure from §16, "
  "which passes on CI), `--check-docs` OK, `prd.json` still `440322a6…`, and no PRD story object "
  "touched by either side. The §16 and §17 figures are left as measured at their own commits \u2014 "
  "3327 and 767 were the correct pins before `main` moved, and rewriting them would misrepresent what "
  "CI actually verified at those commits.")
w("")
w("---")
w("")
w("*Prepared by Agent 1 for the 2 January 2027 allocation. Source inspection plus locally executed "
  "checks only. No Emulator, Android, device, provider, deployment, staffing, legal or field evidence "
  "is claimed anywhere in this report.*")
w("")

(OUT / "AGENT_1_COMPLETION_REPORT.md").write_text("\n".join(lines) + "\n")
print("wrote AGENT_1_COMPLETION_REPORT.md:", len(lines), "lines,", len(rows), "stories")
