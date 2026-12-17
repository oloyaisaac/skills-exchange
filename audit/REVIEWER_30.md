## 2026-11-24 iteration21 addendum — NOT READY

FULL-057 confirmed: successful collection evidence could omit the externalId sent at initiation;
the conditional comparison waived the job binding. New success now requires a usable stored job
reference and a nonblank provider externalId exactly equal to it (no normalization). Missing/
unusable provider reference stays UNKNOWN/recoverable; conflicting reference or malformed stored
job path requires NEEDS_RECONCILIATION. No collection retry or reservation release inferred.

The live stored-record mapper rejects non-string jobId values instead of String-coercing them.
One SOURCE mapper contract (helper file4pass1fail ->5pass) pins this seam; it is not assembled
callable/axios execution.

New success writes add providerExternalId and jobReferenceEvidenceVersion=1 in the existing atomic
success/escrow patch. Existing successEvidenceVersion=1 remains monetary evidence: historical
terminal semantics/records are unchanged, not silently upgraded or backfilled. Both polling and
callback pull-verification remain on the shared path; providerReferenceId comes from storage,
callback bodies are still locator hints only. No new endpoint, rules, client payload or fee/flag.

4 new compiled-runtime cases: expanded42-case baseline39pass3fail ->42pass. Seven existing
positive/stale/money/currency fixtures carry the actual initiation job reference; assertions exact.
4 new compiled orchestration+real commit/update helper cases with fake Firestore cover provenance/
escrow staging, missing/mismatch no-effect, stale binding and competing queries. Fake commits are
explicitly serialized: initial unsynchronized execution exposed this fake's known lack of commit
isolation, not real Firestore behavior. A missing payable-budget fixture was corrected, not a
production eligibility gate.2 real Firestore handler cases written/unrun for competing commits/
shared updateTime and missing-reference recovery. No provider call or real isolation proof.

Four compiled probes: allow missing reference/remove equality/remove stored binding/omit checked
provenance fail3/3/1/3 tests; exact restored. Additional SOURCE mapper probe fails1; exact restored. Build2686/2686 backend=2235core+451callable0fail/skip
and core90/80/90 floor96.68/90.49/96.48 PASS. Rules228total/215runnable/13Storage-gated unchanged;
handler declarations/pin278 (2 added, not locally executed). Prior CI does not verify this work.

## 2026-11-24 iteration20 addendum — NOT READY

Fresh baseline: root /home/user/skills-exchange, branch arena/15535ed2-skills-exchange,
HEAD88d4caeb99dc36ff3d50a6819d5aaecfdc573259. Inherited ordinary index differs from HEAD:
195 MM/744 staged deletions/3 AD/502 untracked entries; no reset/stage/discard. Build and2673
backend tests plus248 CI-declared guards passed before edits. Existing prd.json (lower-case,
not a new PRD) already tracked50 requested workflows plus5 defects with acceptance/evidence fields.
Complete PRD/requirements read and dependency/decision inventory retained outside Git; no legacy
story rewritten. New confirmed defect FULL-056 brings mission to56 and total stories398. Root
current_story/last_updated/blocked_stories refreshed; historical completed list/objects preserved.

FULL-056: collection monetary evidence accepted tiny nonzero decimal fractions after Number
rounded them to whole UGX. Both parser and direct adapter decision now require zero-only decimal
fractions BEFORE conversion; then retain existing safe-integer/positive/amount/currency checks.
A fractional response cannot certify provider success or lock escrow. Invalid evidence stays
uncertain; later exact evidence can recover. Whole integers/zero-only suffixes retain compatibility.
No fee/rounding/status migration, money balance arithmetic, client payload, rules or flag changed.

4 new compiled-runtime regressions: expanded baseline35pass3fail ->38pass; covers parser/direct
adapter bypass, sub-ULP/safe-limit/long decimal fractions, invalid-no-effect, later exact recovery,
duplicate terminal verification and exact-format controls. Three compiled probes (parser only,
decision only,both) fail2/2/3 tests; exact restored. Fresh build2677/2677 backend=2231core+446callable,
0fail/skip, core90/80/90 floor unchanged96.68/90.46/96.48 PASS. Injected confirmation dependencies
are not Firestore isolation, provider or Android evidence. No real provider call/deploy/push/commit.

## 2026-11-24 continuation iteration19 addendum — NOT READY

Closed the unused users/{uid}/verification client-write override: all client writes are denied,
including identity reviewers; existing owner/canReadKyc reads stay unchanged. No production consumer
or SDK writer for this nested bucket was found. It is not a second KYC decision store, and closing
it does not migrate or erase historical records or implement an operator workflow.

Retired the unused Android workerId/Boolean submitGuarantorVerification overload to unconditional
false with no SDK/consent side effects; removed its private delete/recreate helper. The rules had
already denied those direct guarantor writes. Live repository calls the typed consentVersion
server-callable overload, whose body/payload/cancellation semantics remain byte-identical. No
fallback to the retired overload is allowed. Guarantor uploads/reads/server intake are unchanged.

4 new SOURCE tests: baseline2pass2fail ->4pass. Four separate source probes (reviewer write
restored, legacy fabricated success, legacy consent side effect, repository wired to retired
overload) each fail1 test, exact restored. Existing Kotlin verification invariant updated;2 new
real-rules cases cover anonymous/owner/stranger/legacy/all7 role admins, create/update/replace/
delete, surviving data, unchanged owner/reviewer read controls and rules-disabled SDK controls.
Real rules and Kotlin checks are WRITTEN NOT RUN locally without Java/JDK; source checks do not
prove rule evaluation, Kotlin runtime, operator compatibility or legal erasure.

TypeScript build2673/2673 backend=2227core+446callable PASS0fail/skip; core floor unchanged96.68/
90.46/96.48. Rules declarations/pins228total=215runnable+13Storage-gated (not an emulator-run claim).
FULL-039 remains IMPLEMENTING and overall NOT READY. Changes local/uncommitted on88d4cae; prior
merged PR236 CI does not validate them. No new endpoint/policy/fee/flag/provider call/push/deploy.

## 2026-11-24 continuation iteration18 addendum — NOT READY

KYC and training decision records now deny every client create/update/delete, including legacy
and role-scoped admins and freshly authenticated owners. Legacy KYC creation bypassed callable
age/private-path/queue contracts; reviewer updates bypassed audited review, while direct deletion
could erase a decision and enable delete/recreate. Document-read capability is not write authority.
Owner/canReadKyc reads and approval vocabularies are unchanged. Existing Admin SDK KYC submit/
resubmit/review/guarantor mirror and account-erasure paths remain unaffected; their separate gates
are not certified by rules bypass. Android KYC intake/correction already invokes callables and
training status uses getMyWorkerTrainingState; only stale Android comments changed this slice.

No production training completion writer exists. FULL-038 programme/evidence/operator workflow
remains unfinished: denying the client backdoor does not implement certification. No endpoint,
programme/duration/fee/retention policy or operator authority invented. Old manual admin-client
writes and individual decision deletion will intentionally fail. Real rules, callable/operator
compatibility and erasure/hold acceptance must precede rollout; no deploy authorized.

6 new SOURCE contracts: baseline2pass4fail ->6pass. Six rules-source mutation probes restored
reviewer writes separately: KYC create/update/delete failed1/2/2 tests, training each failed1; exact
bytes restored. Vocabulary guard retires the dead legacy client helper, requires explicit complete
mutation denial with no in-block override and matching server approval readers/writer;16 selftests
include legacy half-fixes, comment-only denial, override and transactional-reader drift. This narrow
source check is not a rules compiler/evaluator or overlapping-wildcard proof. Kotlin invariant
expectations and4 real-rules unsafe success expectations updated.3 new real rules cases cover
legacy/all7 role claims, owners/strangers, own-path intake, decision rewrite/delete, unchanged reads
and rules-disabled server controls; WRITTEN NOT RUN locally (no Java/JDK). Kotlin also UNRUN.

TypeScript build and2669/2669 backend=2223core+446callable pass,0fail/skip. Core coverage floor
passes unchanged96.68/90.46/96.48 (line/branch/function). Rules discovery now226total/213runnable/
13Storage-gated, not a local execution claim. Prior merged PR236 CI does not verify these local
iterations. FULL-039 IMPLEMENTING, FULL-038 unfinished, overall NOT READY; actionable backlog
remains. No commit/push/merge/deploy/provider call. All retention/proposal changes preserved.

## 2026-11-24 continuation iteration17 addendum — NOT READY

FULL-039 quote create: explicit PENDING/13-key proposal-only schema, optional id binding, zero/absent
response, typed display/time and safe numeric values. Existing eligibility/moderation/licence/stamp,
reads and update/delete denials retained. No authoritative submission/selection, arithmetic, actual
business limits, policy/time provenance or consent is proved.5 added SOURCE cases4pass5fail->9pass,
6 source probes1fail each restored;3 real rules cases/control paths written/unrun locally. Backend
2663/2663=2217core+446callable, unchanged core floor. No Android quote writer or decision/operator
endpoint invented. Read roles, history, consent/receipt and other sinks/integration remain open.
Mission37/4/5/9,0complete/external. Prior retention/narrowing preserved, no new commit/push/deploy/
provider/fee/flag/policy change. Real rules/operator rollout gates remain. NOT READY.

---

## 2026-11-24 continuation iteration16 addendum — NOT READY

FULL-039 stored quotes: no client update/delete, including legacy/role admins and fresh author;
read/create byte-identical, Admin SDK cleanup unaffected. No canonical quote workflow invented;
Android submit/respond are still Room-only. Creation schema/status, read roles and historical quotes
remain unaudited/unreconciled.4 SOURCE cases1pass3fail->4pass, source probes1/1fail exact restored;
3 new real-rules actor/control cases+2 strengthened denials WRITTEN NOT RUN locally. Backend2658/
2658=2212core+446callable, unchanged core floor. Role-helper test no longer falsely binds quotes to
canMonitorJobs after its mutation grant is removed. No read privilege widening.
37NOT_STARTED/4BLOCKED/5IMPLEMENTING/9TESTING,0complete/external. Iteration15 retention preserved;
no new commit/push/deploy/provider/fee/flag/policy change. Real integration gates and backlog remain.

---

## 2026-11-24 continuation iteration15 addendum — NOT READY

FULL-046 IMPLEMENTING: bounded server-only policy-bound retention cursors, timestamp+full-path,
completed-page checkpoint CAS/wrap, no-op redaction provenance, bounded-disjunction hold lookups and
collection-group timestamp index config.14 compiled/fake cases pass,2654backend/446callable, unchanged core floor;
mutations8/2/1/1 rejected/restored.2 handler+1 checkpoint rules case written/unrun locally. Source/
hold serialization, deployed index/scheduler proof and approved legal policy remain open. No legal
period/action/blank fields changed.37 NOT_STARTED/4 BLOCKED/5 IMPLEMENTING/9 TESTING, none complete.

PR236 merged externally; CI at88d4cae passed Android compile/unit/release and backend handler/build/
docs, rules failed. Main diagnostic run49610938449 atbf5bb276:201pass2fail13skip; stale provider admin
suspend/badge-payload success assertions corrected without production rule widening. Prior CI is not
verification of this current local patch. No new commit/push/deploy/provider call in iteration15.

---

## 2026-11-24 continuation iterations13–14 addendum — NOT READY

FULL-039 provider admin overrides/self-issued trust badge and client deletion narrowed to owner
catalogue; FULL-040 live dispute filing moves to strict server receipt, no direct client mutation or
legacy replay/local decisions. This is not complete client-write audit or FULL-019 financial freeze/
payout serialization. Historical trust/case recovery and evidence/readback remain open. Backend
2640/2640;19 new Node cases (9 runtime/fake +10 source checks). Provider source probes1/1/1, filing
compiled probes1/2/1 rejected/restored.8 new rules,2 handler,3 Kotlin and strengthened queue case unrun;
no Java/SDK/emulator/device/deployed evidence. Current inline-copy count186, not old188.55 mission
stories, none complete/external; no fees/flags/provider/deploy/commit/push change. Older report below
is historical, not a current production certification.

---

## 2026-11-24 continuation iteration12 addendum — NOT READY

FULL-055 in-app activation notification now persists in grant/audit transaction; stable invocation
reference, read-only retry and honest past-tense copy. Failure to persist notice denies new grant;
lost committed response retains all3 records, without claiming delivery. No historical backfill,
push/handset proof, suspension notification recovery or privileged direct provider-write repair.
Backend2621/2621;8 new Node cases, mutation probes rejected3/1/3 then restored. Strengthened1 real
Firestore case and added1 response-loss case; all3 FULL-055 emulator and2 Compose cases remain
WRITTEN NOT RUN locally. No Java/SDK/device/deployed verification.55 mission counts unchanged;
FULL-038 completion unfinished. No deploy/provider/commit/push; older reports below are historical.

---

## 2026-11-24 continuation iteration11 addendum — NOT READY

FULL-055 TESTING: callable activation prerequisites/grant/audit share one commit; active retry
revalidates read-only, competing provider revision aborts, unknown commit is reconciled without
claiming rollback. Existing suspension compensation and two capabilities preserved. Android bound
receipt and honest unconfirmed UI are source-tested only. Backend2613/2613,14 new Node cases;
mutations rejected1/2/8 with restore. Two real-Firestore and two Compose tests remain WRITTEN NOT RUN.
No Java/SDK/device/deployed proof, durable notification recovery or privileged direct-write fix.
FULL-038 course/duration/operator completion unfinished.55 mission stories, none complete/external.
No new deploy/provider/commit/push; historical report below is not current production certification.

---

# REVIEWER 30 — Complete End-to-End Production Readiness

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `17b9bc8`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** the capstone. Not a new subsystem, but one question asked of everything the other
twenty-nine reviews found: **could this be released to a real user with real money today, and if
not, what exactly is in the way?**

---

## 0. What this report is, and what it is not

`PRODUCTION_READINESS.md` records a **point-in-time** assessment at baseline `6b39a10`
(2026-11-19): 13 release domains, **0 PASS**, 15/15 specialist reviewers FAIL, verdict
**NOT PRODUCTION-READY**. That document is a historical record and it is correct to leave it intact.

This report is the current one. I re-checked each of its blocking claims against the source at
`17b9bc8` and against the live CI and repository configuration. Most are no longer true — they were
fixed in areas 1–29. **The verdict is still NOT PRODUCTION-READY, but for a different and much
smaller reason**, and that distinction is the whole value of this review.

---

## 1. The 2026-11-19 blockers, re-measured

| # | Domain | 2026-11-19 | Verified at `17b9bc8` | How I checked |
|---|---|---|---|---|
| 1 | Build & code integrity | FAIL — module did not compile; backend build exits 2 | **PASS** | CI `Compile and unit tests` + `Release build (R8 + shrink)` green at `c656014`; `gradle.properties` no longer carries `D:/` |
| 2 | Release engineering | FAIL — hardcoded `D:/`, R8 off, no release key, no `predeploy` | **PASS** | `app/build.gradle.kts:70` `isMinifyEnabled = true`; `signingConfigs.release` uses `releaseKeystoreFile()` and aborts with a message if absent (`:372`); `firebase.json:11` has `predeploy` |
| 3 | Application security | FAIL — `jobs` **and** `messages` world-readable; Africa's Talking key committed; no App Check; no rules tests | **PASS** | `firestore.rules:587` restricts `jobs` to owner/assigned/admin; `:687` restricts `messages` to author/participants/admin; `FirebaseService.installAppCheck()` installs PlayIntegrity (debug provider on debug builds); `Firestore rules tests (emulator)` runs in CI |
| 4 | Safety & emergency response | FAIL — SOS was a logging stub returning `SENT` | **PASS** | `index.ts:2023` `onSosIncidentCreated` sends real SMS via `sendSmsAlert` and FCM to `sos_dispatch`, and records `status`/`delivered`/`recipients` on the incident |
| 5 | Payments | FAIL — no refund function; device fabricates `DISBURSED` | **PASS** | `index.ts:1388` `performEscrowRefund`; device payout throws `UnsupportedOperationException` (`MoMoPaymentService.kt`) |
| 6 | Privacy, KYC & compliance | FAIL — erasure cascade over-deletes | **UNCHANGED SCOPE** — verified fixed in **area 15**'s report, not re-derived here |
| 7 | Authentication & identity | FAIL — phone signup never created a credential | **PASS** | `FirebaseService.kyc:761` `PhoneAuthProvider.getCredential`; `:877` `verifyPhoneNumber`; `:907` `verifyPhoneCode` → a Firebase UID exists only after verification |
| 8 | Data & persistence | FAIL — `exportSchema=false`, no migration tests | **PASS** | `AppDatabase.kt:36` `exportSchema = true`; `DatabaseMigrationChainTest` (1016 lines) walks v11→v34 against real schema JSON in `app/schemas/` |
| 9 | Backend & integrations | FAIL — build red, no FCM send, unthrottled webhook | **PASS** (build verified by CI, not locally — see §3) | 49 https handlers; FCM sends at `index.ts:1968, 2076, 4151`; refund/payout paths provider-gated |
| 10 | QA & testing | FAIL — 355 tests could not execute | **PASS** | CI executes the Android unit suite, 37 backend `.test.mjs`, and the rules emulator suite on every PR |
| 11 | Performance & reliability | FAIL — **no telemetry**; offline queue never replays | **STILL FAIL** | no Crashlytics/Analytics/Perf dependency anywhere in `app/build.gradle.kts`; offline replay fixed in **area 23** |
| 12 | UI/UX & accessibility | FAIL — 178 inline strings, 59 null content descriptions, 99 × `5.sp` | **IMPROVED; the size defect is now FIXED** | 1008 string resources used at 1000 `stringResource` sites across 2 locales; 186 inline sentences across eight spellings, frozen by `check_ui_copy.mjs` at a 612 baseline (no slack — the counter fails on the 613th); the privacy policy's five sections are now resources in both locales; no `fontSize` below 10sp (was 42). Two of the original numbers (`5.sp`, null descriptions) are withdrawn as metrics — §5, §5a |
| 13 | Documentation & traceability | FAIL — 81 "BUILD SUCCESSFUL" claims, `file:///d:/` links | **PASS** | `check_doc_links` — 114 links resolve, no host-absolute; `check_onboarding_docs` names CI as the compiler |

**Result: 11 of 13 domains now PASS or are verified fixed elsewhere; 2 do not.** I have to be
careful with the arithmetic here, because the previous version of this line said "10 PASS, 3 FAIL"
and the table never supported it:

| Verdict | Domains | Count |
| --- | --- | --- |
| **PASS** | 1, 2, 3, 4, 5, 7, 8, 9, 10, 13 | 10 |
| **PASS** — fixed, verified in area 15's report rather than re-derived here | 6 | 1 |
| **STILL FAIL** — no crash/ANR/analytics dependency anywhere in the build | 11 | 1 |
| **IMPROVED, not passing** — 179 inline sentences across eight spellings remain (§5d/§5e) and there is no TalkBack pass; the privacy policy and the navigation drawer are now translated; the *size* defect is fixed and a second locale exists, but the domain is not. The privacy policy itself is inlined and monolingual | 12 | 1 |

So: **11 pass, 2 do not**, and neither of the two is what blocks release. The decisive reason
remains §2 — a deploy credential that has never existed.

---

## 2. F-30.1 — the one thing that is still hard-blocked, and it is not code (BLOCKER)

`REMAINING_TASKS.md` calls it **N9**. I verified it rather than citing it:

```
$ gh api repos/oloyaisaac/skills-exchange/actions/secrets
secrets: (none)
FIREBASE_SERVICE_ACCOUNT present: False
```

`.github/workflows/deploy.yml` deploys `firestore:rules`, `firestore:indexes`, `storage` and
`functions` from `main`, and refuses to proceed without that secret — loudly, with a `::error::`,
which was proven on the merge of PR #61 (runs 46471764697, 46474589650).

**Consequence, stated plainly:** every rule hardened in areas 1–29 — and this audit series added
several — **has never been live**. The rules file in the repository is a document, not a
deployment. The emulator suite proves the rules *would* behave; nothing proves the project in
production is running them.

This is the only item on the list that cannot be closed by a code change, and it is the reason the
verdict cannot be PASS. It needs one person with project access to create the service account and
set the secret. Everything else is code, and code can be fixed.

## 3. What I could not verify, and will not claim (honesty limits)

| Claim | Why it stays unverified |
|---|---|
| Kotlin compiles, tests pass | **No JDK in this environment** (area 29; `REMAINING_TASKS` N12). Every Android claim in this report is static analysis plus the CI result at a named sha. CI passing *is* the evidence; I did not run it. |
| `functions/` builds | `tsc: not found` — `node_modules` not installed here. CI's `Backend build and tests` is the evidence. |
| ~~Migration tests exist~~ | **Was wrong — corrected.** I wrote that no dedicated migration harness exists. There is one: `DatabaseMigrationChainTest`, 1016 lines, which builds a real v11 file from `src/test/resources/migration/`, asserts every consecutive version from 11 to 34 has exactly one migration, and walks the exported schemas in `app/schemas/`. I searched `app/src/test` for the word "migration" and concluded from an empty result that none existed **before** reading the directory listing that contained it. That is the identical error this report criticises elsewhere: asserting an absence I had not actually established. |
| The system works under load | No load, soak, or chaos testing exists in the repo. Performance is **UNVERIFIED**, not "good". |

---

## 4. F-30.2 — there is no observability, so "is production healthy?" has no answer (MEDIUM)

`app/build.gradle.kts` declares no Crashlytics, no Analytics, no Performance Monitoring. The
backend logs (`console.error` × 12) and that is the entire production signal.

So the first question any on-call engineer asks — *are users hitting the crash we just shipped?* —
has no answer for this app. Every defect in this 30-area audit was found by reading code, because
reading code is the only instrument that exists. That is a defensible way to build a prototype and
an indefensible way to run a marketplace that holds escrow.

**Recorded, not fixed.** Adding a crash reporter is a dependency and a policy decision (PII in crash
logs, a data-processing agreement), not a patch. It belongs in the release checklist with a named
owner, which is where §6 puts it.

## 5. F-30.3 — accessibility: a bad metric hid a real defect (LOW, now FIXED)

This section originally said "`5.sp` usage went **99 → 118** while individual areas fixed their own
accessibility symptoms" and called it a regression nobody owned. Every part of that was wrong.

`grep -c '5\.sp'` matches `0.5.sp` (letter spacing) and `15.sp` (line height) as readily as a 5.5sp
font. There were **zero** `fontSize = 5.sp` declarations in the app, before or after. The number went
up because the codebase grew, and it never measured text size at all.

What it concealed was real. Measured properly, 42 declarations sat below 10sp:

| Size | Uses | Example |
| --- | --- | --- |
| 8sp | 1 | `GPS LIVE` in the header |
| 8.5sp | 2 | `VERIFIED RESIDENT` on a provider card |
| 9sp | 27 | "Rate", "Hours", escrow mode descriptions |
| 9.5sp | 12 | assorted labels |

Those are the two badges that tell a user whether the app knows where they are and whether the
worker is verified — at a size that has to survive being read on a cheap phone in daylight.

All 42 are raised to 10sp, which sits one step below the theme's own `labelSmall` (11sp) rather than
being invented. `check_text_scale_floor.mjs` (51st guard) makes the floor mechanical and fails on a
regression. Sizes remain in `sp`, so they still scale with the user's font setting — `dp` would have
been the genuinely unfixable version, and none exists.

The lesson is about the metric, not the pixels: a cross-cutting number computed with a sloppy regex
is worse than no number, because it invites a confident conclusion. Area 26 passed while this
regressed and area 30 reported the regression backwards.

## 5b. F-30.5 — the inline-copy figures did not re-derive either (LOW, corrected)

Row 12 has carried three numbers since area 30: 178 inline strings, `stringResource` "0 → 26", and
later "0 → 19". Only the last survives measurement. Computed on the current tree and on `17b9bc8`,
the commit area 30 measured:

| Counter | At `17b9bc8` | Now |
| --- | --- | --- |
| `Text("…)` literal | 207 | 207 |
| `Text(text = "…)` | 252 | 252 |
| `stringResource(` sites | 19 | 19 |
| `<string>` resources | 19 | 19 |

The `Text("` figure is **207**, not the 203 I first published. `grep -E` is line-oriented and four
calls put the string on the line after `Text(` (`AccountCenterSheets.kt:236`,
`AdminDisputeArbitrationSheet.kt:139`, `JobPipelineKanban.kt:567`, `QuickRequestDrawer.kt:840`); the
guard's JavaScript `\s` crosses newlines and counts them. My own arithmetic should have caught it —
203 + 252 is 455, not the 459 that `check_ui_copy.mjs` prints — and did not, because I copied the
total from the guard and the parts from grep without checking that they summed.

That is the same defect a sixth time, in the sentence describing the fifth. `check_audit_numbers.mjs`
now recomputes all four figures and fails when the document disagrees; it caught this one on first
run.

Neither 178 nor 26 matches any counter I can construct, and both counts are identical at the reviewed
commit and today, so neither can have been a measurement of this tree at either time. `grep -c` on
`Text(` counts occurrences while `-n | wc -l` counts lines; the two differ by hundreds here, which is
the likeliest origin. The direction of the claim was right — copy was not externalised and now
partially is — but the magnitudes were not derived from anything.

Every figure above is now stated with the counter that produces it, because a bare count invites the
reader to trust a definition they cannot see. `check_ui_copy.mjs` prints the figure itself, so it cannot
drift out of the document without the guard saying so.

**Superseded by §5d.** The guard printing a number only helps if the guard counts everything; it was
counting two of seven spellings. The 459 is now 552, and the difference is debt that was always there.

## 5a. F-30.4 — "59 null content descriptions" was also a bad metric (LOW, withdrawn)

Area 12 counted 61 `contentDescription = null` declarations and treated the number as evidence of an
unlabelled interface. It is not. In Compose, a decorative icon **must** have `contentDescription = null`
so the screen reader skips it; the label belongs to the control, not the glyph. A count of nulls rises
as an interface adds icons, exactly as the `5.sp` count rose as the codebase grew.

Measured properly, on the current tree:

| Question | Answer |
| --- | --- |
| How many `contentDescription = null` sites? | 61 |
| How many sit inside an `Icon(` / `Image(` call — i.e. decorative by definition? | **60** |
| The 61st | inside a `when` that picks an icon vector (`WorkerVerificationStatusView.kt:76`) — decorative too, but a naive window scan misses it |
| How many are inside a button that has a visible `Text` label? | **3** — the label is the button's accessible name, which is correct Compose |
| How many `IconButton`s have no accessible name at all? | **0** (`check_ui_copy.mjs` scans the whole button block) |

None of them is a defect.

The difference between this and `5.sp` is what was underneath. `5.sp` concealed 42 text sizes below
the floor; this concealed **nothing** — the one genuinely undetectable-by-grep accessibility defect,
an icon-only button with no name, was already policed and already clean. The defect was claimed to be
59 sites of severity and was actually zero. That is a worse error in the same family: the audit
reported a number it had not measured against the thing it named.

This is withdrawn as evidence. Domain 12 still FAILS, on the grounds that survive measurement: 203
inline `Text("…")` sentences, no `testTag` for automation, one unreviewed Swahili draft, and no
TalkBack pass on a device — that last one is the only claim here that no local check can make.

## 5c. F-30.6 — crash reporting is a leak until the app stops logging identifiers (item 3's real blocker)

Item 3 read as a dependency-management task: add `firebase-crashlytics`, apply the plugin, done. The
dependency work is in fact low-risk now that the library versions have been checked, but the task is
**not** safe to do first. Adding Crashlytics changes what leaves the device.

Crashlytics uploads two things without being asked: the message of every uncaught exception, and the
arguments of any `log()` call the app makes. Exception messages are arbitrary interpolated strings. On
this tree:

| Measure | Count |
| --- | --- |
| `Log` call sites in `app/src/main` | 102 |
| …that interpolate a value | 82 |
| …that pass the message through `GuarantorValidators.scrubIdentifiers` | **2** |

`NIN CM31019880042E rejected` is the shape of string this app puts in an `Exception` — the existing
test for `scrubIdentifiers` uses exactly that. A run of five or more digits is an identity or contact
number in this market, and there is nothing between such a string and the network once a crash reporter
is installed.

`scripts/check_no_pii_logs.mjs` already closes the part that can be closed by grep: a log line that
interpolates a **named** sensitive field without a masking call fails the build. It cannot see a value
that arrives inside an arbitrary message, which is precisely the crash-report channel. So the honest
sequence is:

1. ~~Route exception reporting through one helper that scrubs before recording.~~ **DONE** —
   `CrashSafeReporting.message(e)` added; the 41 `Log` sites that interpolated `e.message` now go
   through it, and `scripts/check_crash_reporting_scrub.mjs` fails if a new one does not.
2. Decide what the app may send at all — `scrubIdentifiers` masks digit runs, not names, addresses or
   free-text chat, so the privacy notice has to say what a crash report contains. **Drafted, awaiting
   approval:** `docs/privacy/CRASH_REPORTING.md` sets out three options, recommends redaction at the
   boundary, and lists the five privacy artefacts that must change first. It is explicitly
   *not* policy until `DECISIONS.md` records a dated approval.
3. Only then add the dependency.

The `scrubIdentifiers` docstring used to claim it stopped identifiers reaching "crash reports [and]
analytics payloads". It cannot be, on its own: it is opt-in and was used at two call sites. That claim
is now corrected in the source rather than left as a guarantee the next engineer would rely on.

**Step 1 changed the count honestly.** Before: 2 of 102 `Log` sites scrubbed. After: **45**
`CrashSafeReporting.message` sites — every `Log` line in `app/src/main` that interpolates an exception
message now goes through the same helper, with no second idiom left beside it — and 0 unscrubbed
exception messages. What did *not* change is the
limit of the fix — `scrubIdentifiers` masks digit runs, so names, addresses and free-text chat still
survive it. Steps 2 and 3 remain, and until step 2 is decided, a crash reporter would still send more
than the privacy notice describes.

### On the tooling, which was checked rather than assumed

- **AGP 9.3 compatibility is real but conditional.** The Crashlytics Gradle plugin (3.0.8) works on
  AGP 9; two failure modes are documented upstream and neither applies here. The mapping-file-ID
  resource was silently dropped under AGP 9.3.1 ([firebase-android-sdk#8564]) — that report was
  resolved as a **KTX artifact** problem, and this project uses the main modules only. The
  `uploadCrashlyticsMappingFile` task is not registered when R8 is enabled through AGP 9.3's new
  `optimization.enable` DSL ([#8545]) — this project still uses the legacy `isMinifyEnabled` /
  `isShrinkResources` pair, so it is on the path that works.
- **There is no `google-services.json` in the repository**, so the plugin runs under
  `MissingGoogleServicesStrategy.WARN` and Firebase is initialised at runtime. A plugin that needs
  static configuration must therefore **degrade to "no crash reporting"** rather than fail the build —
  and the release build in CI has no config, so CI can prove it compiles and nothing more.
- The repository is not on a KTX artifact anywhere, which is the specific cause behind #8564.

None of that changes the order above. It only means the dependency step, when it is reached, is not a
version gamble.

**The order is now enforced, not just written down.** `docs/privacy/PROCESSORS.md` rule 1 says a
processor must be named before it is enabled, and nothing checked it — so
`scripts/check_privacy_processors.mjs` now fails if a diagnostics or analytics dependency appears in the
build without a row in the processor list, and also fails if a reporter is added while
`CRASH_REPORTING.md` still says `PROPOSAL`. Verified by adding `firebase-crashlytics` to
`app/build.gradle.kts`: two violations, exit 1.

[firebase-android-sdk#8564]: https://github.com/firebase/firebase-android-sdk/issues/8564
[#8545]: https://github.com/firebase/firebase-android-sdk/issues/8545

## 5d. F-30.7 — the copy counter did not count the privacy policy (MEDIUM, open)

§5b established that the "459 inline sentences" figure is the honest one, and `check_ui_copy.mjs` freezes
it. Both were measuring a subset. The counter looks for two spellings:

```
Text(\s*"          text = "
```

The app passes most of its copy through named composable parameters instead. Measured across
`app/src/main/java/com/example/ui`:

| Spelling | Count | Counted by the guard? |
| --- | --- | --- |
| `Text("…")` | 207 | yes |
| `text = "…"` | 252 | yes |
| `title = "…"` | 41 | **no** |
| `label = "…"` | 30 | **no** |
| `subtitle = "…"` | 12 | **no** |
| `body = "…"` | 8 | **no** |
| `message = "…"` | 2 | **no** |
| **Total** | **552** | 459 |

So the real debt is ~20% larger than the number the document states and the guard enforces.

### Why this one matters more than the count

The eight `body =` strings are the **entire text of the privacy policy** shown to users, in
`AccountComplianceDialog.kt:388–430`. They are:

- **inlined**, so not translatable: `app/src/main/res/values*/strings.xml` contains no privacy copy at
  all;
- **the legal instrument** a user accepts by tapping "I Understand & Agree", and that acceptance is
  recorded as a server receipt against `policyVersion`;
- **long prose**, unlike a title — the thing most likely to be misunderstood by the low-literacy users
  `docs/safety/SAFETY_DESK_RUNBOOK.md` is written for.

A Swahili speaker reads the terms of their own consent in English, and nothing in the repository says so.
This is not a metric quibble; it is the one document whose wording has legal effect.

### What is not claimed

- Not claimed: the policy is wrong or misleading. Reading it, it is unusually honest — it names the
  legal holds, says there is no round-the-clock arbitration, and corrects an earlier "encryption at
  rest" claim. The *content* is better than most; the *delivery* is monolingual.
- Not claimed: 552 is the final number. There may be further spellings; this is what a broader pattern
  finds, and naming the pattern is the durable part.

### The fix, in order

1. ~~Widen the counter to named copy parameters, and move the baseline in the same commit.~~ **DONE** —
   seven spellings, baseline 472 → 552 in one commit. Verified by adding a `LegalSection(title=…,
   body=…)`: caught at 554, where the old counter would have seen nothing.
2. ~~Externalise the five privacy sections to resources first.~~ **DONE** — 10 resources (5 titles, 5
   bodies) in `values/` and `values-sw/`; the copy debt fell 552 → 542 and the baseline was lowered to
   match. The Swahili is a draft, marked as such in the file.
3. Then the `title`/`label`/`subtitle` sets, which are ordinary UI copy and can follow the existing
   slow-drain pattern. **STARTED** — `NavigationDrawer.kt` is drained (31 labels → 36 resources in both
   locales, debt 651 → 612). It held 28 of the 78 strings in this set, the largest single file.

Step 1 is mechanical and would break the build until step 2 or the baseline moves together. Doing it
properly means one commit that changes the counter *and* states the new number, not a counter that
suddenly fails for whoever touches the file next.

## 5e. F-30.8 — the eighth spelling: copy written as an expression (MEDIUM, open)

§5d widened the counter from two spellings to seven. Seven was still wrong.

Every one of those patterns requires the quote to follow `=` immediately. The most common button shape
in the app does not:

```kotlin
text = if (isSubmitting) "Submitting…" else "Submit"
```

Measured across `ui/`: **109 literals on 58 lines** matched no spelling. The counter said 542; the
truth was **651**. A screen of loading-state labels could have been added and the guard would have
stayed green.

### What was added, and what was deliberately not

`countConditionalCopy` counts a literal only when the line assigns to a copy parameter, no existing
spelling already matches it, and it is not an `UPPER_CASE` constant. That last exclusion matters:
`text = if (done) "NOT_STARTED" else "DRAFT"` is a status token, and counting it would put a number in
the baseline that no translator can ever remove. **12 such constants** were excluded.

The obvious over-correction — count every quoted literal in `ui/` — was measured and rejected: **1,985
literals**, most of them keys, routes and format fragments. A metric that counts those is not a measure
of translation debt, and a baseline of 1,985 would never move.

### The number moved the wrong way, again

542 → **651**. Third time in this series that fixing a counter *raised* the figure: 178 → 459 → 552 →
651. Each rise is not new debt. It is the same debt, counted for the first time. The pattern is worth
naming plainly: **every number in this document that was produced by a regex has been too low**, and
the ones that were too high were hand-typed.

### Caught in the act

`check_audit_numbers.mjs` is a second implementation of the same count, on purpose. After the widening
it still said 542 while the copy guard enforced 651 — the document would have quoted a figure nothing
enforced. That is the same divergence as §5d's directory-root bug (591 vs 552), one layer along, and it
was caught because the two are checked against each other on every run rather than trusted.

### Still not claimed

651 is not the floor, but I checked one suspected gap and it is **not** one. Multi-line concatenation
looked like a blind spot — 13 sites end a copy line with `+` and continue on the next, with a further
25 fragments. It is not:

```kotlin
text = "Deleting an account needs a sign-in from the last five minutes. " +
    "Verify below to continue — you will stay on this screen.",
```

That is **one sentence** split for readability, and `text = "` matches it once. Counting the
continuation fragment would count the same sentence twice. The metric measures sentences, not literals,
and on this shape it is already right.

What genuinely remains outside the definition: string templates assembled in `remember {}` or in the
view model, and copy held in data rather than composed at a call site. Neither was measured, and I am
not going to guess a number for them.

The durable part is not the number — it is that the definition is now written next to the pattern,
which is what every previous version of this metric lacked.

## 6. Release checklist — what is actually left

Ordered by what blocks a release, not by effort.

| # | Item | Owner | Evidence it is done |
|---|---|---|---|
| **1** | Create the Firebase service account; set `FIREBASE_SERVICE_ACCOUNT` | project owner (human) | `deploy.yml` runs green on `main` and the rules suite is re-run *inside* the deploying job |
| 2 | Confirm the deployed rules match `firestore.rules` | on-call | a denied read of another user's job in production, not just in the emulator |
| 3 | Add crash + ANR reporting — **blocked on a privacy decision, not on tooling** | engineering + privacy | a deliberate crash in a release build appears in the console **having shipped no identifier**: see §5c |
| ~~4~~ | ~~Attack the `5.sp` debt~~ | **DONE** | 42 sizes below 10sp raised; `check_text_scale_floor.mjs` fails if one returns |
| ~~5~~ | ~~Migration test harness for Room v27→vN~~ | **DONE — already existed** | `DatabaseMigrationChainTest`, 1016 lines, v11→v34. I had listed it as missing because I searched for the wrong thing (see §3) |
| 6 | Load/soak test the escrow and refund paths | engineering | measured throughput and error rate at a stated load |
| 7 | Money E2E against the MTN MoMo sandbox | engineering | `REMAINING_TASKS` task 18 — needs a sandbox credential |

Items 1–2 gate **release**. Items 3–7 gate **operating** it responsibly, and item 4 is a debt
that is cheap now and expensive after the first accessibility complaint.

---

## 7. The honest verdict

**NOT PRODUCTION-READY — one hard blocker, not thirteen.**

The 2026-11-19 assessment described a product that could not compile, could not deploy, leaked
private data to unauthenticated clients, fabricated money movements, and claimed an emergency
response it did not perform. That product is gone; areas 1–29 replaced it.

What remains is a codebase whose own audit found 26 verified defect reports, with
`REMAINING_TASKS` showing every defect-level finding N1–N11 and N13 fixed — and a **deployment that
has never run**, because a secret was never created.

I want to be precise about the risk that leaves. The rules are tested against the emulator and the
tests are in CI. The deploy pipeline is written, and its refusal path is proven. But "tested" and
"live" are different states, and the gap between them is this release. A reviewer who called this
PASS on the strength of a green suite would be reporting the repository, not the service.

*Everything upstream of that secret is as ready as static analysis and CI can establish. Nothing
downstream of it has happened yet.*

---

## 8. Series closing note

Thirty areas, thirty reports, `audit/REVIEW_INDEX.md` at **29 of 30 `REPORT VERIFIED`** before this
one and 30 after.

The recurring defect in this codebase was never a hard bug. It was **the app saying something it
could not substantiate**: a retry that never retried, a rating count that was actually a job count,
a scheduled time shown as "yes", a district the phone never found, a dispatch reported as `SENT`
that was a log line. Area 30 exists to ask that question of the whole system at once, and the
answer is the same at system scale: the repository's claims are now backed by evidence, and the one
claim that is not — that the rules are live — is the one claim no commit in this repository can
make true.

## 9. Completeness check

- [x] Every 2026-11-19 blocker re-measured rather than quoted
- [x] Named the specific file and line for each PASS
- [x] Distinguished PASS from PARTIAL from STILL FAIL instead of rounding up
- [x] Stated what could not be verified and why, instead of inferring it
- [x] Separated a human-only blocker from engineering work
- [x] Recorded a cross-cutting regression (§5) that no single area owned

**REPORT VERIFIED.** This closes the 30-area series.
