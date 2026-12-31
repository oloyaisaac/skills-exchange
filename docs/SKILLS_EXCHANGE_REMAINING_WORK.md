# Skills Exchange — Remaining Work and Roadmap

**Companion to:** `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` (the audit and its evidence)
**Date:** 2026-11-24 · **Branch:** `arena/15535ed2-skills-exchange`
**Mode:** historical roadmap snapshot. The current GAP-011/GAP-015 status below and in `prd.json` supersedes the initial NOT_STARTED entries; no deployment or money movement is authorized.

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
| **GAP-004** | Audit every money-moving admin call | **CLOSED** — every mutating admin callable is attributed | Current audit guard: 17 mutating admin callables classified with required audit records, 18 disclosing callables recording reads, 12 read-only callables explicitly classified, and 53 admin-gated callables detected. Earlier smaller totals in the audit history are dated baselines, not current counts | Keep the guard's pinned total, fail-closed read floors, and category checks strict | none | **CLOSED** |
| ~~**GAP-005**~~ **CLOSED (REM-102)** | Admin audit guard sees every gate form | **CLOSED** — historical 7/2/9/23 counts were superseded as the guarded callable set grew. The current checker detects all supported gate forms, including `adminCan`, and reports 17 mutating callables, 18 disclosing read callables, 12 read-only classifications, and **53 admin-gated total**; the dashboard queue's four sensitive-read branches are pinned fail-closed. | — | none outstanding | — | — |
| ~~**GAP-006**~~ **CLOSED (REM-102, mostly)** | Role-based admin authorization | **WIRED** — the current capability guard reports **47 callable surfaces gated on 22 capabilities, 0 administrative callables left on the flat claim, and 5 party-scoped reads confirmed**. Their administrative alternatives call `adminCan`, requiring `checkAdminCaller` (signed MFA) before `actorCan`; ordinary party paths remain. The backend recognizes eight roles, while the separate read-only dashboard prototype allowlists five. What remains is operational: no live administrator has been inventoried or migrated onto scoped claims, so a legacy `admin: true` token without `adminRoles` still resolves to `LEGACY_ADMIN_ROLES` (every backend role). The code path is enforced when scoped roles are present; role rollout is an owner/operator task, not a code change. | Inventory and approve scoped claims for live admins; complete the separate portal's approved specification/access model and named-operator authorization | Owner/operator provisioning only after approval; do not populate the roster from this workspace | — | — |
| ~~**INT-001**~~ **CLOSED (REM-103)** | Job status bridge (REQUESTED↔POSTED) | **CLOSED, and the finding was real but different.** This described a missing `REQUESTED`↔`POSTED` mapping; the app's state machine actually starts at `DRAFT` and moves to `POSTED`, so there was never a `REQUESTED` status to map. The real defect underneath was a **status drift between the two halves of dispatch**: the runner accepted `{"POSTED", "QUOTING"}` while the Firestore query that finds jobs asked for `POSTED` alone, so a job stopped being matched **the moment a worker quoted on it** — the exact moment competition between workers is the point, presenting as a quiet marketplace rather than a bug. The query now derives its filter from the runner's exported allowlist, and `scripts/check_dispatch_status_agreement.mjs` refuses a literal there. | — | none outstanding | — | — |
| ~~**INT-002**~~ **CLOSED (REM-102)** | `dispatchEnabled` writer | **WIRED** — this said "NOT IMPLEMENTED — no writer exists", and for a long time that was true in the worst possible way: the dispatcher only matches `dispatchEnabled === true`, and the customer's own status card told them to switch on a control that existed nowhere in the app, so **every job the app created was silently excluded from dispatch** while looking like it was waiting for workers. Now written at job sync (`FirebaseService.kt:1649`, `"dispatchEnabled" to true`) with the reasoning recorded in place: one behaviour, no fake opt-out starting from `false`. | — | none outstanding | — | — |
| ~~**INT-003**~~ **CLOSED (REM-103)** | Jobs without coordinates | **HANDLED AND REPORTED** — this said "BEHAVES SILENTLY — no skip reason". `resolveCentre` returns null for a job with no pinned coordinates and the runner records `NO_LOCATION` with the reason "job has no pinned coordinates" rather than guessing a district centroid (D-2026-11-24-2). The silent part was the real defect and it is fixed at the other end: the app now WRITES `latitude`/`longitude` on job sync (`FirebaseService.kt:1630`), so jobs no longer resolve to `NO_LOCATION` by default. | — | none outstanding | — | — |
| ~~**INT-004**~~ **CLOSED (REM-104/105)** | Matching end-to-end proof | **DONE, and it found a real defect** — this said "NOT IMPLEMENTED — no E2E test" with the acceptance "electrician job → electrician only". `matchingEndToEnd.test.mjs` now runs a job through the REAL discovery, eligibility and ranking modules into the runner with only the Firestore port substituted, and proves: an electrical job contacts three electricians and **not one** plumber standing on the same corner; geography, contract and suspension guards all hold on the composed path; and a job with no coordinates contacts nobody. Writing it surfaced the defect behind it: **the query precision and the write precision could diverge** — at 40 km and above `coveringCells` asked for precision-3 cells while every provider is stored at precision 4, so the query matched nothing and discovery reported "no eligible worker in any configured radius" in a city full of workers. Fixed by querying at the stored precision and chunking past the 30-value `in` cap. | — | none outstanding | — | — |
| ~~**INT-005**~~ **CLOSED (REM-099)** | Policy version on jobs | **MECHANISM DONE** — `computeStampedQuote` writes `platformFeePolicyVersion` + `platformFeeBps` onto the quote, and `validateStoredQuote` honours the stamp. No job carries one yet because `computeStampedQuote` has no caller (matrix §3 item 3), so this row is closed as a *mechanism*, not as an adopted practice. No fee changed. | One call at job creation, which needs an approved rate | — | — |
| **INT-006** | Versioned commission | **PARTLY** — this said "BROKEN — hardcoded 10 %". The hardcoded constant is still the only rate in force, and that is a business decision (`D-2026-11-24-37`), not a coding gap. What changed: the *re-pricing* bug is fixed — a job priced under one rate stays valid when the rate changes (REM-099) — and `resolveFeePolicy` / `policyUsableInProduction` exist and refuse to charge an unapproved rate. | Choosing the rate and adopting `computeStampedQuote` at job creation | Business decision + legal Q1 | INT-005 | **P0 before money** |
| **INT-007** | Digital job agreements | **NOT IMPLEMENTED** | Whole feature | `job_agreements` + both-party accept + screen | INT-001 | **P1** |
| ~~**INT-008**~~ **CLOSED (PR #280)** | Dispute field migration | **DONE** — owner decision D-2026-11-24-85 confirms `jobRef`/`raisedBy`/`respondentUid` as additive aliases; legacy-only reads remain supported, `ESCALATED → APPEALED` is explicit, and duplicate-filing/retention guards include legacy live statuses. Functions build and Node tests pass 2,949/2,949; 43 focused adapter/resolution/retention tests and 14 client-boundary tests pass. PR #280 CI passed the Firestore handler emulator assertions for additive writes, legacy-shaped resolution, duplicate filing, and retention holds, plus documentation, rules, Android, and supply-chain checks. Migration/backfill preserves existing collections and legacy/schema fields; targeted appeal-overturn cleanup of transient resolution fields remains allowed. No historical backfill or payout changes. | Keep D-2026-11-24-63 live shape; preserve legacy binding fields; no payout changes | — | — |
| **INT-009** | Cancellation policy | **NOT IMPLEMENTED** | No policy/fee | Policy + `refundEscrow` wiring | legal terms | **P1** |
| ~~**INT-010**~~ **CLOSED (REM-106)** | Consent content-hash | **DONE** — this said "PARTIALLY IMPLEMENTED — no content hash". `buildConsentRecord` now pins a SHA-256 per published version (`CONSENT_CONTENT_HASHES`, literal dated keys) and **refuses to build an acceptance** for a version whose text is not pinned, so the receipt evidences *what was read* rather than *which label was current*. A republish under the same version is now a failing build: the digest has to be edited by hand alongside the text. Guarded by `check_consent_content_hash.mjs`, which refuses a **computed** map key — my first draft used `[CONSENT_VERSION]`, which re-keyed the map on a version bump and made the guard unfireable. | — | none outstanding | — | — |
| ~~**INT-011**~~ **CLOSED (REM-106)** | Legal holds in retention sweep | **WIRED** — this said "BUILT BUT NOT INTEGRATED — sweep ignores holds". It does not: `applyRetentionPolicy` calls `idsUnderActiveDispute(candidates)` before planning, which queries `disputes` for the candidates' job ids with a live status and passes them to `retention.heldDocumentPaths`. Held paths are counted as `retained` and skipped in both the purge and the anonymise loops. The hold lookup **fails closed**: a query error holds the whole batch rather than deleting during an outage. | — | none outstanding | — | — |
| ~~**INT-012**~~ **CLOSED (REM-108)** | Data correction | **DONE** — this said "NOT IMPLEMENTED — No callable". The platform shipped **export** and **erasure** and nothing in between, which is the gap a person actually hits: the record is *wrong*, and deleting the account is not the answer. `requestDataCorrection` / `decideDataCorrection` / `withdrawDataCorrection` + a `data_correction_requests` rule. It is a **request, not a write**: the fields people most need corrected (a KYC legal name, a verified payout phone) are exactly the ones that must not be self-served. `currentValue` is read **from the record** inside the callable, so a request cannot be made against a value the client invented; an approval is refused if the stored value changed while the request was open; and the person who asked **cannot decide it**. | — | none outstanding | — | — |
| **INT-013** | Enforcement records | **BUILT BUT NOT INTEGRATED** | No collection | `users/{uid}/enforcement`; gate capabilities | GAP-006 | **P1** |
| **INT-014** | One incident store | **PARTIALLY IMPLEMENTED** | Two parallel models | Merge `incidentReporting` into `reports` | INT-013 | **P1** |
| **INT-015** | Operator roles | duplicate of GAP-006 | — | — | — | **P1** |
| **INT-016** | Sensitive-access read audit | **BUILT BUT NOT INTEGRATED** | Chain not persisted | Wrap reads; persist; verify job | GAP-006 | **P1** |
| ~~**GAP-007**~~ **CLOSED (REM-107)** | Block a user | **DONE** — this said "NOT IMPLEMENTED — zero code", and it was the one safety control a user can exercise without an operator (`user.suspend` and `incident.investigate` both need an admin and a case). `blocking.ts` + `blockUser`/`unblockUser` + a `blocked_users` rule + a `loadBlockedUids` port: **dispatch never contacts a worker the poster blocked**, the rule is directional in input but **mutual** in effect, the blocked person is never told (a "you have been blocked" signal is itself contact), and an unreadable block list **fails the tick closed** rather than being treated as empty. | — | none outstanding | — | — |
| **GAP-008** | Age confirmation | **NOT IMPLEMENTED** | Zero code | 18+ gate at signup + server check | legal | **P1** |
| **GAP-009** | Prohibited services policy | **NOT IMPLEMENTED** | No list | Policy list + taxonomy filter | legal | **P2** |
| **GAP-010** | Professional licensing check | **NOT IMPLEMENTED** | No licence field | Licence field + verification for regulated trades | legal | **P2** |
| **GAP-011** | Payment receipts | **IMPLEMENTING** | Refund-specific trusted provider status adapter and end-to-end refund receipt commit remain missing; collection receipts and payer history/detail UI exist | First obtain current authoritative MTN documentation or written MTN confirmation of a refund-specific status operation; verify its request, response, authentication, and status semantics, bound to the exact refund reference, amount, and currency. Only then consider an adapter and owner-authorized provider-backed acceptance; no provider call or gate change before that evidence. | MTN | **P1** |
| ~~**GAP-012**~~ **CLOSED (REM-106 audit)** | Review moderation | **WIRED** — this said "BUILT BUT NOT INTEGRATED — no hide/restore path". The path exists end to end: `decideReviewReport` (capability-gated on `review.moderate`) reads the report, resolves the review, calls `reviewModeration.decideReport`, then **recomputes** the subject's aggregate from every review's visibility rather than adjusting a running counter — which is the part that matters, since a subtraction on a drifted total is how a hidden review stays in the average. Visibility is written inside the same transaction as the report status. | — | none outstanding | — | — |
| **GAP-013** | Provider responses to reviews | **NOT IMPLEMENTED** | No field | Response field + rules | GAP-012 | **P3** |
| ~~**GAP-014**~~ **CLOSED (REM-108 audit)** | Report abusive reviews | **WIRED** — this said "NOT IMPLEMENTED — No report type". The report type exists: `REVIEW_REPORT_REASONS` in `reviewModeration.ts`, `fileReviewReport` (which refuses the review's own author, and requires an evidence reference for any reason that asserts a fact), and the `reportReview` callable that calls it. Decision is `decideReviewReport`, capability-gated on `review.moderate`. | — | none outstanding | — | — |
| **GAP-015** | Dispute appeals | **VERIFICATION_PENDING** | Exact-head CI (51978318999) and Android (51978318988) pass at 924cc54993ee83081ef4169ff09424846cb56134 after the handler-job retry; same-SHA push runs 51978313712/51978313731 also pass. The first handler attempt failed in the concurrent collection-receipt test (`INVALID_ARGUMENT: Transaction is invalid or closed`); cause unconfirmed. No dedicated authenticated Android customer-flow/device test covers submission and server read-back | Record the customer-flow/read-back verification; no money movement on appeal | INT-008 (implemented) | **P1** |
| **GAP-016** | Admin web dashboard | **ENGINEERING PROTOTYPE; OPERATIONAL GAP OPEN** | A limited read-only prototype and scoped queue callables exist for engineering review; approved technical architecture/access, operational workflows, deployment, and named operator authorization remain outstanding | Approve the specification/access model and operator roster before operational expansion | GAP-006 / ADMIN-001 | **P2** |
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
INT-012, INT-013, INT-016, GAP-007, GAP-012, GAP-014.
*GAP-015's implementation and exact-head Firestore emulator/Android CI checks are present; only a dedicated authenticated customer-flow/device verification remains. GAP-011 is not code-only until the provider-specific refund-status contract is independently verified.*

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
The current sandbox has no Java/JDK, Android SDK, Firebase CLI, or local Firestore emulator, so local Android/emulator execution is blocked. Hosted paths exist in `.github/workflows/android.yml` and `.github/workflows/ci.yml`; only results for the exact pushed commit count. GAP-019/GAP-020 still require physical-device verification.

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
- **Build:** GAP-006, GAP-007, INT-013, INT-014, INT-016.
- **Why:** role boundaries, auditability, and user blocking still need their own completion work.
- **Verification:** exact-head hosted CI run 51978318999 and Android run 51978318988 passed for 924cc54993ee83081ef4169ff09424846cb56134 after rerunning the failed handler job; same-SHA push runs 51978313712/51978313731 also passed. The first handler attempt failed in a concurrent collection-receipt test (`INVALID_ARGUMENT: Transaction is invalid or closed`); the cause is unconfirmed. No dedicated authenticated Android customer-flow/device test verifies submission plus server read-back, so keep VERIFICATION_PENDING until that check is recorded. Appeal itself moves no money.
- **Test:** a KYC-only operator is refused a refund; a denial appears in the audit chain.

### Phase 4 — Money correctness (gated on law)
- **Build:** INT-005, INT-006, GAP-011, INT-009.
- **Why:** the 10 % is hardcoded and unversioned.
- **Test:** a legacy job keeps its original rate after a policy change.
- **Gate:** **do not start until GAP-022 is answered.**

### Phase 5 — Agreements, disputes, reviews
- **Build:** INT-007, INT-008, GAP-012, GAP-014.
- **Test:** INT-008 additive-write, legacy-shaped resolver, duplicate-filing status, and retention-hold assertions passed in PR #280's Firestore emulator CI. GAP-015's callable, transactional audit, independent-decider and preserved-history paths passed exact-head hosted CI (run 51978318999) and Android compile/Robolectric checks (run 51978318988) at 924cc54993ee83081ef4169ff09424846cb56134 after rerunning a failed handler job; independent same-SHA push runs 51978313712/51978313731 also passed. The initial handler failure was in a concurrent collection-receipt test (`INVALID_ARGUMENT: Transaction is invalid or closed`) and remains unexplained. A dedicated authenticated Android customer-flow/device test remains unrecorded; no device end-to-end or money movement is claimed.

### Phase 6 — Legal surface and pilot
- **Build:** GAP-008, GAP-024, GAP-023.
- **Then:** GAP-019 device pilot with real people.

---

# 4. PRD CHANGES MADE BY THIS AUDIT

Historical record of the original planning audit: it added `GAP-001` … `GAP-026` (26 stories) without promoting or deleting existing stories. Subsequent source review corrected GAP-011 and GAP-015 from their stale initial `NOT_STARTED` claims; the current statuses and evidence are in `prd.json` and the table above.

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

---

# 6. MASTER AUDIT, ROUND 1 — FINDINGS THE OWNER MUST DECIDE

This section records conflicts and blockers found while implementing REM-109 … REM-117. Nothing here is
resolved unilaterally: each is a decision the owner has to make, and the code either does the safe thing or
stops.

## 6.1 `exportMyData` is a general-purpose data download

**The standing directive for T50 says: "no general data download".** The repository ships `exportMyData`
(a callable) plus `DataBackupHelper.exportAndShareFile`, and `MainScreen` wires them to a button in the
privacy sheet: the export produces a JSON file and hands it to the Android share sheet.

That is a general-purpose data download in every sense the directive cares about — it leaves the platform,
it is a file, and it contains a copy of the person's record. It also predates this round (it is not new
work), and it is the DSAR access route under DPPA 2019, which the same directive requires.

**They cannot both be satisfied.** Three options, and the choice belongs to the owner:

1. **Keep it** and read "no general data download" as applying to the NEW features (statements, invoices,
   records) rather than to the statutory access request. This is the interpretation I would expect, and it
   is why I did not change the code.
2. **Replace it with an in-app viewer** that shows the same data on screen and cannot be exported. This
   satisfies the directive literally, and it means a person cannot take their own data to a lawyer or a
   new platform — which DPPA's access right arguably requires.
3. **Restrict it** to a support-mediated request (the person asks, an operator confirms identity, the file
   is produced once and logged). This is the most defensible legally and the slowest for the user.

**Not changed in this round.** Changing it would either break a statutory route or silently narrow it, and
neither is mine to do.

## 6.2 Notifications are not delivered by anything verifiable

Every notification path (`sendSmsAlert`, the Africa's Talking and UgaText providers, FCM) is implemented
and unit-tested, and **none of it can be executed here**: there is no provider credential and no device, so
"does a worker actually receive the SMS when a job is dispatched" is unverified rather than verified. The
same is true of the in-app push path. `MSG-*` records claim delivery; those claims were never reproduced in
this environment.

Consequence: REM-109's fix means dispatch now SELECTS real jobs. Whether the selected worker hears about it
is untested.

## 6.3 The rules have never been deployed, so every rules change here is source-only

`firestore.rules` is enforced by the emulator suite in CI and by nothing else. The production project's
deployed rules are unknown from this checkout. Everything this round added to the file — job history,
`platform_config`, recovery requests, bug reports, price revisions, verified-identity protection — is
therefore **proposed**, not active. Deploying it is a gated action and was not taken.

## 6.4 Verified-identity protection assumes `worker_kyc` survives

REM-112 freezes `fullName`/`phoneNumber` for a verified account by reading `worker_kyc` from the rules.
That is correct for erasure (`deleteMyAccount` removes both) and for a normal delete (the delete rule now
refuses when verified). It is **not** correct if an operator ever deletes a `worker_kyc` document by hand
while leaving the profile: the identity would silently become editable again. There is no guard against
that today, and adding one requires a decision about what a "revoked verification" looks like — which is
also what T19's re-verification flow needs, so the two should be designed together.

## 6.5 The Android app cannot be compiled or run here

No JDK, no Android SDK, no device. Everything Kotlin in this round is **written and statically checked**
(braces, types reviewed by hand, contract guards) and **has never been through a compiler**. That includes
the Google sign-in fallback, the new client service methods, and the callable contracts. CI is the compiler
of record. No Kotlin change in this round may be described as verified.

## 6.6 The worker's identity field is now load-bearing, and legacy rows may not carry it

REM-118 made `assignedProviderUid` the field the rules compare against, because the comparison it replaced
(`request.auth.uid == assignedProviderId`) was between a Firebase uid and a catalogue id and could never be
true. That fix is correct for every row the current app writes. It is **not obviously correct for rows
written before the field existed**, and the code cannot tell you which kind a row is.

The rules keep a legacy fallback — `request.auth.uid == resource.data.assignedProvider` — OR'd beside the
uid check. That is a guess that the older field held a uid on some rows. Three possibilities, and this round
cannot distinguish them without a production read:

1. every live row has `assignedProviderUid` (the app has written it since AUDIT-R17/R18), in which case the
   fallback is dead code and harmless;
2. some rows carry only `assignedProvider` with a uid in it, in which case the fallback is what lets those
   workers finish and be paid;
3. some rows carry only `assignedProviderId` with a catalogue id, in which case **those workers cannot
   complete a job and cannot be paid**, and no fallback can help them because their row has no uid at all.

Case 3 needs a data migration, not a rule change: a backfill that resolves `assignedProviderId` to the uid
of the worker it names. That is a production write and was not performed.

**Owner decision needed:** which case applies. Suggested check, read-only:

```
# jobs whose assigned provider has no uid recorded
SELECT jobId, assignedProviderId, status FROM jobs
WHERE assignedProviderUid IS NULL AND assignedProviderId IS NOT NULL
```

If that returns rows in `IN_PROGRESS`, those workers are stuck now and the backfill is urgent.

## 6.7 A status change is now a two-step write, and the second step can fail

`transitionJobStatus` mirrors after writing locally and **reverts** the local row when the server refuses.
That is the honest behaviour — a local status the server does not share is invisible divergence — but it
changes what the user experiences: a refused transition now shows as a status that briefly changed and then
changed back, with a `REVERTED` audit row as the only trace.

The alternative designs, neither chosen:

- **write-through first**: send to the server, write locally only on success. Cleaner, but every transition
  becomes unusable offline, and the app is used on connections where offline is normal.
- **queue and reconcile**: write locally, enqueue the mirror, let the existing `drainPendingActionQueue`
  retry. Consistent with how SOS and job creation already behave, but it means a status can be locally
  believed for an unbounded time, which is exactly the divergence REM-118 fixed.

**Owner decision needed:** whether offline status transitions matter enough to justify the queue. The
current behaviour fails closed and tells the truth, at the cost of a dead tap when offline.

## 6.8 Evidence requirements now gate adverse dispute outcomes — and that changes what an administrator can do

REM-120 requires evidence on file before an administrator may decide **against** a party (any outcome except
`NO_ACTION`), and a stated reason of at least ten characters. This is a real restriction on an operator: a
dispute with nothing attached can only be dismissed, not refunded or suspended on.

That asymmetry is deliberate. An open dispute **blocks settlement of the job** (`settlementPermitted`), so a
rule requiring evidence for *every* outcome would make an evidence-free dispute permanently undecidable — and
permanently freezing a worker's pay is worse than any outcome the rule was protecting against. `NO_ACTION`
moves nothing, so dismissing a baseless claim needs no justification beyond being recorded.

**Owner decision needed:** whether that is too strict for the pilot. A resident who is defrauded will rarely
have a photograph of the fraud; they may have a message thread, a call log, or nothing but their account of
it. Today an administrator facing that case can only dismiss it, or ask the resident to attach something. If
the pilot needs to act on testimony alone, the change is one line — but it should be a decision, not a
convenience, because the same line lets a worker be suspended on an unsupported report.

## 6.9 The appeal window is seven days and is not configurable

`APPEAL_WINDOW_MS` is a constant. A week is long enough for a resident to notice an outcome and act, and short
enough that a worker's money is not held behind an appeal nobody has filed. It is measured from
`disputes/{id}.resolvedAt`.

Two consequences worth stating. **First**, an appeal does not extend the settlement freeze: raising one moves
the dispute to `ESCALATED`, which `liveStatusToWorkflowStatus` maps to `APPEALED`, which blocks settlement
until it is decided — so a party can freeze the other's money for as long as an administrator takes to look.
The rate limit (10/minute) bounds how often they can *file*, not how long the queue is. **Second**, there is no
escalation beyond one appeal: an `OVERTURNED` decision reopens the investigation, and the second decision is
final.

**Owner decision needed:** whether one appeal is enough, and whether an undecided appeal should auto-resolve
(the overturned path) or auto-uphold (the original decision stands) after some interval. Both are defensible;
doing nothing is the one option that lets a queue become a lever.
