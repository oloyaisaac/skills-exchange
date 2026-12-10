# Skills Exchange — Remaining Work and Roadmap

**Companion to:** `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` (the audit and its evidence)
**Date:** 2026-11-24 · **Branch:** `arena/15535ed2-skills-exchange` @ `09c1c77`
**Mode:** planning only. Nothing here has been built, deployed, migrated or transacted.

Statuses use the same vocabulary as the audit. IDs reuse existing PRD story IDs where one exists;
`INT-0NN` are the integration stories added by the PR #183 audit; `GAP-0NN` are new, for gaps that had
no story at all.

---

# 1. COMPLETE REMAINING-WORK TABLE

| ID | Feature / task | Current status | What is missing | What is needed | Dependencies | Priority |
|---|---|---|---|---|---|---|
| **GAP-001** | Deploy rules, indexes, functions | **NOT IMPLEMENTED — never deployed** | Any real deployment | Firebase service-account secret in repo secrets; run `deploy.yml` | owner provides credential | **P0** |
| ~~**GAP-002**~~ **CLOSED (REM-101)** | Worker submits identity verification | **WIRED** — this said "BROKEN — `uploadKycDocument` never called". `uploadKycDocument` is still uncalled, correctly: its docstring marks it SUPERSEDED because it writes `users/{uid}/kyc/`, a prefix the `worker_kyc` creation rule rejects. The chain that actually exists is `uploadKycVerificationPhoto` → `submitWorkerKycApplication` (creates `worker_kyc/{uid}`, `kycStatus: SUBMITTED`, photos, timestamp) ← `SkillsExchangeViewModel.submitKycDocuments` ← `MainScreen.kt:1213`. Verified by reading the call sites, not by assuming; the backend comments that said otherwise were stale and are fixed. | — | none outstanding | — | — |
| ~~**GAP-003**~~ **CLOSED (REM-101)** | Admin KYC approval writes a real document | **WIRED** — this said "BROKEN — `.update()` on a non-existent doc". Review now goes through `writeIfUnchanged`, which takes its `create()` branch when the document is absent, and refuses a decision about a user who does not exist (`GAP-005/D2`) so it cannot conjure an APPROVED row for a phantom worker. | — | none outstanding | — | — |
| **GAP-004** | Audit every money-moving admin call | **CLOSED** — every mutating admin callable is attributed | 0 callables lack attribution; 3 self-attributed, 2 via a dedicated audit writer, 7 via `recordAdminDecision`; guard sees 22 gated callables, was 7 when the gap was measured (REM-077/078/079/080, 2026-11-24) | Keep the guard's pinned total and category checks strict | none | **CLOSED** |
| ~~**GAP-005**~~ **CLOSED (REM-102)** | Admin audit guard sees every gate form | **CLOSED** — this said "BROKEN — checks 7 of 15". The guard now reports 7 mutating admin callables with an audit record, 2 disclosing callables that record their reads, 9 read-only classified, **23 admin-gated total**, and it fails on an unclassified one rather than skipping it. | — | none outstanding | — | — |
| ~~**GAP-006**~~ **CLOSED (REM-102, mostly)** | Role-based admin authorization | **WIRED** — this said "BUILT BUT NOT INTEGRATED". `requireCapability` is now called at **37** sites across `index.ts`; `check_capability_enforcement.mjs` reports **20 callables gated on 11 capabilities, 0 still on the flat claim, 3 party-scoped confirmed**, and it is a CI gate. What is NOT done is the operator half: no deployed administrator has been migrated onto scoped `adminRoles` claims, so a token carrying `admin: true` and no role list still resolves to `LEGACY_ADMIN_ROLES` (every capability). The code path exists and is enforced when roles are present; rolling the claims out is §3 item 8 of the gap matrix, not a code change. | Rollout of scoped claims to live admins | Operator action: create a super_admin, assign roles, revoke the blanket claim | — | — |
| ~~**INT-001**~~ **CLOSED (REM-103)** | Job status bridge (REQUESTED↔POSTED) | **CLOSED, and the finding was real but different.** This described a missing `REQUESTED`↔`POSTED` mapping; the app's state machine actually starts at `DRAFT` and moves to `POSTED`, so there was never a `REQUESTED` status to map. The real defect underneath was a **status drift between the two halves of dispatch**: the runner accepted `{"POSTED", "QUOTING"}` while the Firestore query that finds jobs asked for `POSTED` alone, so a job stopped being matched **the moment a worker quoted on it** — the exact moment competition between workers is the point, presenting as a quiet marketplace rather than a bug. The query now derives its filter from the runner's exported allowlist, and `scripts/check_dispatch_status_agreement.mjs` refuses a literal there. | — | none outstanding | — | — |
| ~~**INT-002**~~ **CLOSED (REM-102)** | `dispatchEnabled` writer | **WIRED** — this said "NOT IMPLEMENTED — no writer exists", and for a long time that was true in the worst possible way: the dispatcher only matches `dispatchEnabled === true`, and the customer's own status card told them to switch on a control that existed nowhere in the app, so **every job the app created was silently excluded from dispatch** while looking like it was waiting for workers. Now written at job sync (`FirebaseService.kt:1649`, `"dispatchEnabled" to true`) with the reasoning recorded in place: one behaviour, no fake opt-out starting from `false`. | — | none outstanding | — | — |
| ~~**INT-003**~~ **CLOSED (REM-103)** | Jobs without coordinates | **HANDLED AND REPORTED** — this said "BEHAVES SILENTLY — no skip reason". `resolveCentre` returns null for a job with no pinned coordinates and the runner records `NO_LOCATION` with the reason "job has no pinned coordinates" rather than guessing a district centroid (D-2026-11-24-2). The silent part was the real defect and it is fixed at the other end: the app now WRITES `latitude`/`longitude` on job sync (`FirebaseService.kt:1630`), so jobs no longer resolve to `NO_LOCATION` by default. | — | none outstanding | — | — |
| ~~**INT-004**~~ **CLOSED (REM-104/105)** | Matching end-to-end proof | **DONE, and it found a real defect** — this said "NOT IMPLEMENTED — no E2E test" with the acceptance "electrician job → electrician only". `matchingEndToEnd.test.mjs` now runs a job through the REAL discovery, eligibility and ranking modules into the runner with only the Firestore port substituted, and proves: an electrical job contacts three electricians and **not one** plumber standing on the same corner; geography, contract and suspension guards all hold on the composed path; and a job with no coordinates contacts nobody. Writing it surfaced the defect behind it: **the query precision and the write precision could diverge** — at 40 km and above `coveringCells` asked for precision-3 cells while every provider is stored at precision 4, so the query matched nothing and discovery reported "no eligible worker in any configured radius" in a city full of workers. Fixed by querying at the stored precision and chunking past the 30-value `in` cap. | — | none outstanding | — | — |
| ~~**INT-005**~~ **CLOSED (REM-099)** | Policy version on jobs | **MECHANISM DONE** — `computeStampedQuote` writes `platformFeePolicyVersion` + `platformFeeBps` onto the quote, and `validateStoredQuote` honours the stamp. No job carries one yet because `computeStampedQuote` has no caller (matrix §3 item 3), so this row is closed as a *mechanism*, not as an adopted practice. No fee changed. | One call at job creation, which needs an approved rate | — | — |
| **INT-006** | Versioned commission | **PARTLY** — this said "BROKEN — hardcoded 10 %". The hardcoded constant is still the only rate in force, and that is a business decision (`D-2026-11-24-37`), not a coding gap. What changed: the *re-pricing* bug is fixed — a job priced under one rate stays valid when the rate changes (REM-099) — and `resolveFeePolicy` / `policyUsableInProduction` exist and refuse to charge an unapproved rate. | Choosing the rate and adopting `computeStampedQuote` at job creation | Business decision + legal Q1 | INT-005 | **P0 before money** |
| **INT-007** | Digital job agreements | **NOT IMPLEMENTED** | Whole feature | `job_agreements` + both-party accept + screen | INT-001 | **P1** |
| **INT-008** | Dispute field migration | **NOT IMPLEMENTED** | `ESCALATED` unmapped | Additive migration; never delete fields | legal | **P1** |
| **INT-009** | Cancellation policy | **NOT IMPLEMENTED** | No policy/fee | Policy + `refundEscrow` wiring | legal terms | **P1** |
| ~~**INT-010**~~ **CLOSED (REM-106)** | Consent content-hash | **DONE** — this said "PARTIALLY IMPLEMENTED — no content hash". `buildConsentRecord` now pins a SHA-256 per published version (`CONSENT_CONTENT_HASHES`, literal dated keys) and **refuses to build an acceptance** for a version whose text is not pinned, so the receipt evidences *what was read* rather than *which label was current*. A republish under the same version is now a failing build: the digest has to be edited by hand alongside the text. Guarded by `check_consent_content_hash.mjs`, which refuses a **computed** map key — my first draft used `[CONSENT_VERSION]`, which re-keyed the map on a version bump and made the guard unfireable. | — | none outstanding | — | — |
| ~~**INT-011**~~ **CLOSED (REM-106)** | Legal holds in retention sweep | **WIRED** — this said "BUILT BUT NOT INTEGRATED — sweep ignores holds". It does not: `applyRetentionPolicy` calls `idsUnderActiveDispute(candidates)` before planning, which queries `disputes` for the candidates' job ids with a live status and passes them to `retention.heldDocumentPaths`. Held paths are counted as `retained` and skipped in both the purge and the anonymise loops. The hold lookup **fails closed**: a query error holds the whole batch rather than deleting during an outage. | — | none outstanding | — | — |
| **INT-012** | Data correction | **NOT IMPLEMENTED** | No callable | Correction callable + audit | none | **P2** |
| **INT-013** | Enforcement records | **BUILT BUT NOT INTEGRATED** | No collection | `users/{uid}/enforcement`; gate capabilities | GAP-006 | **P1** |
| **INT-014** | One incident store | **PARTIALLY IMPLEMENTED** | Two parallel models | Merge `incidentReporting` into `reports` | INT-013 | **P1** |
| **INT-015** | Operator roles | duplicate of GAP-006 | — | — | — | **P1** |
| **INT-016** | Sensitive-access read audit | **BUILT BUT NOT INTEGRATED** | Chain not persisted | Wrap reads; persist; verify job | GAP-006 | **P1** |
| ~~**GAP-007**~~ **CLOSED (REM-107)** | Block a user | **DONE** — this said "NOT IMPLEMENTED — zero code", and it was the one safety control a user can exercise without an operator (`user.suspend` and `incident.investigate` both need an admin and a case). `blocking.ts` + `blockUser`/`unblockUser` + a `blocked_users` rule + a `loadBlockedUids` port: **dispatch never contacts a worker the poster blocked**, the rule is directional in input but **mutual** in effect, the blocked person is never told (a "you have been blocked" signal is itself contact), and an unreadable block list **fails the tick closed** rather than being treated as empty. | — | none outstanding | — | — |
| **GAP-008** | Age confirmation | **NOT IMPLEMENTED** | Zero code | 18+ gate at signup + server check | legal | **P1** |
| **GAP-009** | Prohibited services policy | **NOT IMPLEMENTED** | No list | Policy list + taxonomy filter | legal | **P2** |
| **GAP-010** | Professional licensing check | **NOT IMPLEMENTED** | No licence field | Licence field + verification for regulated trades | legal | **P2** |
| **GAP-011** | Payment receipts | **NOT IMPLEMENTED** | No receipt type | Receipt document + screen | MTN | **P1** |
| ~~**GAP-012**~~ **CLOSED (REM-106 audit)** | Review moderation | **WIRED** — this said "BUILT BUT NOT INTEGRATED — no hide/restore path". The path exists end to end: `decideReviewReport` (capability-gated on `review.moderate`) reads the report, resolves the review, calls `reviewModeration.decideReport`, then **recomputes** the subject's aggregate from every review's visibility rather than adjusting a running counter — which is the part that matters, since a subtraction on a drifted total is how a hidden review stays in the average. Visibility is written inside the same transaction as the report status. | — | none outstanding | — | — |
| **GAP-013** | Provider responses to reviews | **NOT IMPLEMENTED** | No field | Response field + rules | GAP-012 | **P3** |
| **GAP-014** | Report abusive reviews | **NOT IMPLEMENTED** | No report type | Extend report reasons | GAP-012 | **P2** |
| **GAP-015** | Dispute appeals | **BUILT BUT NOT INTEGRATED** | No live appeal path | Appeal callable + different-decider rule | INT-008 | **P1** |
| **GAP-016** | Admin web dashboard | **NOT IMPLEMENTED** | Whole product | Separate app | GAP-006 | **P2** |
| **GAP-017** | Crash/ANR telemetry | **NOT IMPLEMENTED** | No reporter | Enable after privacy approval | legal | **P2** |
| **GAP-018** | Release signing key + Play artifact | **BLOCKED** | No keystore | You create + store key; signed AAB | owner | **P0 before users** |
| **GAP-019** | Device end-to-end pilot | **NOT DONE** | No device run | Manual pilot, both roles, one job | GAP-001..003, INT-001/002 | **P0 before users** |
| **GAP-020** | TalkBack + accessibility pass | **NOT DONE** | No device pass | Manual audit | APK | **P2** |
| **GAP-021** | MTN sandbox verification | **BLOCKED** | No credential | Sandbox keys | MTN | **P0 before money** |
| **GAP-022** | Escrow legal characterisation | **BLOCKED** | No legal answer | Written opinion | BoU/counsel | **P0 before money** |
| **GAP-023** | DPIA + data-collector registration | **BLOCKED** | No DPIA, no registration | Lawyer + PDPO filing | counsel | **P0 before users** |
| **GAP-024** | Published ToS + Privacy Notice | **DOCUMENTATION ONLY** | Unreviewed copy in `strings.xml` | Lawyer-reviewed text, hosted | counsel | **P0 before users** |

---

# 2. WHAT IS NEEDED, BY CATEGORY

### 1. Work that can be completed entirely in code
GAP-002, GAP-003, GAP-004, GAP-005, GAP-006, INT-001, INT-002, INT-003, INT-004, INT-005, INT-011,
INT-012, INT-013, INT-016, GAP-007, GAP-012, GAP-014, GAP-015.
*All of these are unblocked today and need no external input.*

### 2. Decisions **you** must make as project owner
1. **INT-001**: should a posted job become `POSTED`, or should the dispatcher accept `REQUESTED`?
2. **INT-002**: is automatic dispatch **opt-in per job**, or on by default?
3. **INT-003**: must a job have a location to be posted?
4. **INT-006**: what is the commission rate, and does it vary by category?
5. **INT-009**: do you want a late-cancellation fee at all? How much?
6. **GAP-008**: what is the minimum age?
7. **GAP-009**: which services are prohibited?
8. **Escrow model**: do you intend to hold funds, or should MoMo pay the provider directly?

### 3. Credentials / approvals from external providers
| Need | Type | Where it goes |
|---|---|---|
| Firebase deploy | Service-account JSON | GitHub Actions secret `FIREBASE_SERVICE_ACCOUNT` |
| MTN MoMo | Sandbox API user + key + subscription key | Firebase Secret Manager, never the repo |
| FCM | Server key | Secret Manager |
| Play Console | App signing + upload key | Play Console; keystore in secure storage |
| Crash reporting | DSN/API key | Secret Manager, only after GAP-017 privacy approval |

**I am not asking you for any of these and will not store them in the repository.**

### 4. Legal / regulatory questions requiring professional confirmation
Escrow characterisation (BoU); merchant-agreement scope for third-party payout (MTN/Airtel);
AML status (FIA); DPIA and registration (PDPO); breach-notification period; cross-border transfer
basis; ToS enforceability; worker classification; age and prohibited-service obligations;
retention periods (currently placeholders in `dataRights.ts`).

### 5. Physical / manual tasks
One supervised pilot job with a real client and a real worker; a device accessibility pass; a
walkthrough of the admin console by an actual operator.

### 6. Testing requiring a device or emulator
INT-004 (emulator), GAP-019 (device), GAP-020 (device), the 219 emulator declarations and 803 Android
tests — **none of which I can run here** (`java: command not found`).

### 7. Must be complete before accepting real payments
GAP-022 (legal) → GAP-021 (MTN sandbox) → INT-006 (versioned commission) → GAP-004 (audited refunds) →
GAP-011 (receipts) → GAP-001 (deployment).

---

# 3. ROADMAP

### Phase 0 — Make the system real (no new features)
- **Build:** deploy rules/indexes/functions. Every mutating admin callable is now attributed and the
  guard sees all four gate spellings (REM-077 through REM-080).
- **Why:** until rules are deployed, nothing else can be tested, and money can move unaudited.
- **Test:** one deploy run where the Deploy step actually executes; emulator suites on deployed rules.
- **Evidence:** a deploy run whose `Deploy` step is `success`, not `skipped`.
- **Must not launch before:** nothing. This *is* the precondition.

### Phase 1 — Worker verification works end to end
- **Build:** GAP-002, GAP-003. KYC form → upload → document → admin approval.
- **Why:** quoting requires `isWorkerKycApproved()`. Today a worker cannot legitimately quote.
- **Test:** emulator test asserting a hired worker goes `SUBMITTED → APPROVED → can quote`.
- **Evidence:** a worker account whose `worker_kyc` document exists and can be approved.

### Phase 2 — Matching actually runs
- **Build:** INT-001..INT-004.
- **Why:** the core product loop is dead.
- **Test:** INT-004 — electrician job, plumber + electrician, one sweep, only the electrician notified.
- **Evidence:** the plumber's uid in no `dispatch_attempts` document.

### Phase 3 — Safety and admin integrity
- **Build:** GAP-006, GAP-007, INT-013, INT-014, INT-016, GAP-015.
- **Why:** every admin is currently omnipotent and unlogged; users cannot block anyone.
- **Test:** a KYC-only operator is refused a refund; a denial appears in the audit chain.

### Phase 4 — Money correctness (gated on law)
- **Build:** INT-005, INT-006, GAP-011, INT-009.
- **Why:** the 10 % is hardcoded and unversioned.
- **Test:** a legacy job keeps its original rate after a policy change.
- **Gate:** **do not start until GAP-022 is answered.**

### Phase 5 — Agreements, disputes, reviews
- **Build:** INT-007, INT-008, GAP-012, GAP-014.
- **Test:** INT-008 must load a legacy dispute and still resolve it.

### Phase 6 — Legal surface and pilot
- **Build:** GAP-008, GAP-024, GAP-023.
- **Then:** GAP-019 device pilot with real people.

---

# 4. PRD CHANGES MADE BY THIS AUDIT

New stories only; **no existing story's status was changed, none promoted, none deleted**:

`GAP-001` … `GAP-026` — 26 stories, all `NOT_STARTED`, with dependencies and acceptance criteria.

> **Note on honesty:** several of these describe work that a reader might assume is done because a
> module or callable exists (e.g. review moderation, enforcement, sensitive-access audit). They are
> `NOT_STARTED` as *integrations* deliberately. The `SAFETY-0NN` and `INT-0NN` stories track the
> modules; these track reaching the user.

---

# 5. FINAL DIFF VERIFICATION

This audit must not have changed functional code. Verified by command:

```
git status --porcelain            -> only docs/ files and prd.json
git diff --stat -- functions app firestore.rules storage.rules .github  -> (empty)
```

If that diff is not empty, this audit is invalid and must be reverted.
