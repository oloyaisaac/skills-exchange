# Evidence-Based Skills Exchange Audit — Sections A–K

**Audit date:** 2026-11-24 UTC

**Decision:** **NO-GO for pilot or production acceptance on the evidence available.**

**Scope:** Current Skills Exchange worktree, PRD story inventory, selected Android/Functions/admin-dashboard source paths, traceability and verification records, and local checks run for this audit. This report does not change PRD status, authorize a financial/provider operation, or certify a deployment.

## A. Executive determination

The repository contains substantial implemented and locally tested backend, Android-source, messaging, directory, safety, and administrative foundations. This audit nevertheless finds **no evidence sufficient to accept a live Kampala/Kira pilot, a production release, or the complete product**. Code presence, a PRD `DONE` label, passing local tests, and a green static guard are not interchangeable with a working Firebase deployment, Android/device journey, real provider delivery, staffed operations, or field acceptance.

The independent reasons for NO-GO are:

1. **Worker verification is not operationally accepted.** Although `KYC-001`–`KYC-007` remain marked DONE, the related `GAP-002` and `GAP-003` submit/review stories are still VERIFICATION_PENDING and depend on each other; `FULL-036`, `FULL-037`, `FULL-054`, and `FULL-055` remain TESTING, `FULL-038` remains IMPLEMENTING, and `SEC-003` remains VERIFICATION_PENDING. Storage behavior for private identity documents has not been exercised. The current Functions training reviewer explicitly refuses APPROVE until a trusted course/attendance evidence source exists (`functions/src/index.ts:7426-7453`). No real reviewer decision or worker activation was performed.
2. **Source wiring is ahead of acceptance.** A bounded authenticated public-provider directory now exists in Functions and is wired into the provider tab/search/map source (`functions/src/index.ts:14058-14099`; `MainScreen.kt:829-852,930-940`; `SkillsExchangeViewModel.kt:1031-1104`). This corrects earlier “no shared directory read path” statements, but it does not establish an accepted directory in a deployed app, a consented local worker cohort, current local supply, or Android/device behavior. The legacy Room browse feed remains alongside the new route.
3. **End-to-end workflow acceptance is absent.** Backend unit/callable tests pass locally, but no Firestore/Storage Rules emulator, Functions-handler emulator, Android build/test, handset, deployed staging, provider, or field journey was run in this audit. Current PRD Phase 25 still has all 61 `FULL-*` stories open.
4. **Money movement is intentionally unavailable.** The recorded D-86 scope defers provider APIs, escrow/fund holding, automated collection verification, refunds, and payouts. The server’s collection/status/refund/payout gates are hard-coded `false`, and the Android collection client returns a local fail-closed result. A cash-settlement acknowledgement is agreement only—not payment proof or fee collection proof. Manual fee handling remains unresolved.
5. **Operational, legal, and recovery controls are not accepted.** The dashboard API is read-only; no approved operational portal, named/provisioned operator roster, staffed SOS/support response, qualified legal/privacy sign-off, live rules deployment, backup/restore drill, or rollback drill was verified.
6. **Evidence records conflict or are stale.** The PRD’s `completed_stories` list does not agree with story-object statuses; the dependency count discrepancy is resolved below; the future-dated readiness document and a legacy Room DAO comment incorrectly say no shared provider-directory read is wired; and GitHub/Git timestamps conflict with the audit clock.

**No PRD story status was changed.** In particular, this report does not promote `FULL-*`, `GAP-*`, `SEC-003`, `ADMIN-001`, `REM-132`, or any other story based on source or local test results.

## B. Scope, provenance, and evidence rules

### Snapshot and preservation

- Authoritative story/status inventory: `prd.json`, SHA-256 `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e`. This matches the continuous execution register’s recorded PRD snapshot.
- Session branch note: `arena/15535ed2-skills-exchange`, base `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`, status `pr_open`. Local `HEAD` is `7bf2f988bf71e4351a9e93d45f635952d18fe908` (`Harden payment evidence and enforcement gates`).
- At audit start the existing worktree had **39 modified tracked files and 2 untracked files** (reported diff stat: 2,867 insertions / 537 deletions). This audit adds the report and companion trace CSV plus a required index entry in `docs/DOCUMENT_MAP.md`; it does not edit application source, decisions, `prd.json`, or story status. Local build output is ignored.
- A prior `gh` query in this session reported PR #294 merged on 2027-01-01 at the local `HEAD`; both that timestamp and the commit date are **future-dated relative to this report’s 2026-11-24 audit clock** and conflict with the latest session branch note (`pr_open`). This is a provenance conflict, not acceptance evidence; no merge, close, push, or branch change was performed.
- `docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md` has a future target date and contains planning and source-review claims. It is not treated as operational acceptance. Its “no shared provider-directory read path” statement is superseded by current source wiring described in Sections D/F, but the source still has not been deployed or device-accepted. `docs/triage/KAMPALA_PIVOT_COMPLETE_STATUS_AUDIT_2026-12-30.md` has a future-dated filename relative to this audit clock and a 2026-11-24 stated execution date; preserve that provenance conflict rather than treating the filename or later timestamps as contemporaneous acceptance.

### Evidence classes used

| Label | Meaning in this report |
|---|---|
| **SRC** | Current worktree source inspection. It proves the code is present in this tree, not deployed or exercised by a user. |
| **LOCAL-RUN** | A command actually executed in this audit against the current, dirty worktree; its exact scope is stated. |
| **RECORDED** | A test/build/CI result already written in the PRD or repository documentation; not rerun here unless explicitly stated. |
| **DECLARED** | A suite count, workflow step, or test plan exists and is structurally pinned; this does not mean the suite ran. |
| **EXTERNAL / FIELD** | Firebase/provider/deployment/operator/legal/device/field evidence. None was established by this audit. |

`prd.json` remains the status source. `requirement_file.md` and `DECISIONS.md` remain product/decision sources. `docs/traceability.md`, the tracker, and the continuous execution register are supporting indices, not substitutes for PRD status or runtime acceptance. The CSV `docs/triage/SKILLS_EXCHANGE_AUDIT_CRITERION_TRACE_2026-11-24.csv` exports every declared acceptance criterion and its story-level PRD source/test fields. It explicitly labels these as **story-level declarations**, not independently verified criterion-to-test links.

## C. PRD inventory, status, dependency, and metadata audit

### Canonical counts

The PRD contains **403 unique story objects**: **235 DONE** and **168 non-DONE**. Raw status totals are:

| PRD status | Stories |
|---|---:|
| DONE | 235 |
| NOT_STARTED | 73 |
| VERIFICATION_PENDING | 31 |
| IN_PROGRESS | 22 |
| IMPLEMENTING | 15 |
| TESTING | 15 |
| UNVERIFIED | 8 |
| BLOCKED | 4 |
| **Total** | **403** |

There are **52 incomplete P0** and **59 incomplete P1** stories when those exact priority labels are counted. The PRD also uses `CRITICAL`, `HIGH`, `MEDIUM`, and `LOW`; they are not silently translated into P0/P1. `UNVERIFIED` is not a pass: the status vocabulary says those earlier completion claims are owned by nobody until reverified. The status guard confirms one vocabulary, evidence-prefixed notes on DONE rows, and a reason for UNVERIFIED rows.

### All non-DONE story IDs, grouped by PRD phase

This is the complete open-ID index, grouped without changing source status:

- **Phase 2 (1):** `SEC-003`.
- **Phase 9 (1):** `ADMIN-001`.
- **Phase 11 (2):** `SCN-003`, `SCN-008`.
- **Phase 12 (22):** `REM-124`–`REM-145`.
- **Phase 17 (8):** `PAY-005`, `REG-001`, `REG-004`, `COMM-002`, `LEGAL-001`, `AUTH-012`, `MAP-003`, `AT-004`.
- **Phase 19 (23):** `REM-003`, `REM-007`, `REM-008`, `REM-009`, `REM-011`, `REM-014`, `REM-017`, `REM-027`, `REM-034`, `REM-035`, `REM-038`, `REM-040`, `REM-047`, `REM-049`, `REM-053`, `REM-056`, `REM-057`, `REM-058`, `REM-059`, `REM-061`, `REM-063`, `REM-065`, `REM-082`.
- **Phase 21 (11):** `SAFETY-001`–`SAFETY-008`, `SAFETY-010`–`SAFETY-012`.
- **Phase 22 (15):** `INT-001`–`INT-007`, `INT-009`–`INT-016`.
- **Phase 23 (23):** `GAP-001`–`GAP-006`, `GAP-009`, `GAP-011`, `GAP-013`, `GAP-015`–`GAP-026`, `SAFETY-013`, `SAFETY-014`.
- **Phase 24 (1):** `MSG-001`.
- **Phase 25 (61):** `FULL-001`–`FULL-061`. Status split: 14 IMPLEMENTING, 28 NOT_STARTED, 4 BLOCKED, 15 TESTING.

Phase-level counts are not release gates. Phase 21 contains 12 `SAFETY-*` story objects; **11 are open** because `SAFETY-009` is DONE. `SAFETY-013` and `SAFETY-014` are open in Phase 23, not Phase 21. The ranges above preserve the gaps rather than implying missing IDs.

### Acceptance-criteria and evidence-field coverage

A parser that understands both JSON arrays and JSON-encoded arrays finds **1,282 acceptance criteria across 402 stories**; `MSG-001` is the sole story without criteria. The earlier 1,165 figure undercounted the 53 JSON-encoded arrays by treating each serialized array as one criterion. The corrected total is 1,112 native-list elements plus 170 elements inside the 53 serialized arrays = 1,282.

PRD field presence is uneven (non-empty counts):

| PRD field | Stories with non-empty data |
|---|---:|
| `files_likely_affected` | 337 |
| `verification` | 319 |
| `unit_tests` / `integration_tests` / `security_tests` / `test_results` | 30 each |
| `verification_note` | 377 |
| `implementation` | 85 |
| `independent_verification` | 26 |
| `evidence_required` | 169 |

These counts describe metadata, not correctness. The PRD attaches source/test fields at story level, so they do not establish that every acceptance criterion has a unique test or that a test exercised its deployed path. The current traceability validator covers **86 high-level requirements across 16 requirement sections, with 2 lacking an automated test**; the story-coverage validator accounts for 403 stories across 34 areas. Neither is a criterion-by-criterion runtime acceptance record.

### Dependency and metadata reconciliation

- Normalizing list values and JSON-encoded `depends_on` strings yields **385 edges**, with **0 missing target IDs**. **83** non-DONE stories have at least one non-DONE direct dependency; **85** have none recorded. The earlier shallow scan’s 67 was caused by not decoding serialized dependency lists; the normalized count matches the PRD snapshot in the execution register.
- One dependency cycle remains: **`GAP-002 → GAP-003 → GAP-002`**. Do not guess which edge to change; preserve it until the owner/history is reconciled.
- The top-level `completed_stories` array has 113 unique IDs, while story objects mark 235 DONE. It omits **131** DONE story IDs and includes **9** non-DONE IDs: `AT-004`, `AUTH-012`, `COMM-002`, `LEGAL-001`, `MAP-003`, `PAY-005`, `REG-001`, `REG-004`, `SEC-003`. The top-level `blocked_stories` set matches the four BLOCKED story objects. Do not auto-reconcile these metadata fields.
- The continuous execution register contains **169 execution items**: 168 non-DONE PRD stories plus one cross-cutting review item, per its initialization policy. Its execution states are 151 QUEUED, 17 LOCAL_VERIFIED_SCOPE_LIMITED, and 1 OWNER_DECISION_REQUIRED. This is **not** a 169th PRD story. `EXEC-169` remains OWNER_DECISION_REQUIRED; the register is not an acceptance or PRD-status source.
- The 15 `RVW-*` review objects are DONE with `review_verdict=FAIL`; “review performed” does not mean “review passed.”

**KYC/training status boundary:** `KYC-001`–`KYC-007` and `TRAIN-001`–`TRAIN-003` remain marked DONE in `prd.json`; this report does not change or reinterpret those statuses as live acceptance. Their recorded verification notes include scope limits. For example, the `TRAIN-002` note says the screen was not found in an earlier review, while current source contains `WorkerTrainingScreen` in `AccountComplianceDialog.kt:1080` and invokes it from `MainScreen.kt:753`. That source correction establishes presence only—not Android execution or verified course completion. Separately, current `reviewWorkerTraining(APPROVE)` fails closed until trusted course/attendance evidence is configured, and the open `GAP-*`, `SEC-003`, and `FULL-*` stories remain independently listed above.

## D. Acceptance-criteria traceability to source and test evidence

The companion CSV contains 1,282 criteria rows plus one placeholder row for `MSG-001`. For every criterion it carries the story’s PRD-declared source paths, verification plan, unit/integration/security test fields, recorded test results, and verification-note pointer. **That is a normalized index of existing claims, not a finding that each criterion is individually covered or accepted.** Selected high-risk trace points from this audit are:

| PRD acceptance scope | Source traced in this worktree | Test/evidence traced | Audit reading / remaining boundary |
|---|---|---|---|
| `SEC-003`: unauthenticated/non-owner users cannot download private identity evidence | `storage.rules`; storage structural checker and `rules-test/storage.rules.test.mjs` | Static storage check is part of CI. The story records behavior tests gated because the Storage emulator rejects uploads before rules run. The current rules suite pin is 246 total, with 233 executable and 13 Storage cases gated. | `VERIFICATION_PENDING`; this audit did not run Storage/Firestore emulator behavior or observe the criterion’s 403 response. |
| `GAP-002/003`, `KYC-*`, `FULL-036/037/038/054/055`: submission, canonical review, queue discovery, training and atomic activation prerequisites | KYC callables in `functions/src/kycSubmission.ts` and `functions/src/index.ts`; Android submission/review plumbing; training source at `functions/src/index.ts:7354-7500` | Node/callable tests are registered and included in the 3,266 local Functions pass. Older PRD notes contain additional FakeFirestore/CI claims, not rerun individually in this audit. | `GAP-002/003` and the cited `FULL-*` stories remain open; `KYC-*` sub-stories remain marked DONE and are not independent acceptance. The dependency cycle, missing emulator/device/operator acceptance, and trusted training evidence remain blockers. `reviewWorkerTraining(APPROVE)` fails closed. |
| `FULL-026/027`: public provider directory and accurate location | `functions/src/publicProviderDirectory.ts`; `functions/src/index.ts:14058-14125`; `FirebaseService.kt:2489-2519`; repository/ViewModel plumbing; provider UI in `MainScreen.kt:829-852,930-940` | `functions/test/publicProviderDirectory.test.mjs` is in the local Functions suite; `check_test_registration` verifies test registration. | Source list/profile path is wired. No provider cohort, handset build, live directory record, deployment, or field freshness/consent check was established. Statuses stay NOT_STARTED. |
| `FULL-025`, `GAP-025`, `INT-004`: eligibility, matching, dispatch and one-worker acceptance | `functions/src/matching/*`; scheduled `sweepDispatchWindows` at `functions/src/index.ts:20334-20420`; transactional acceptance at `20431-20549` | `matching*`, `acceptanceEligibility`, and callable tests are part of the local Node suite; handler/emulator scenarios are separately declared. | Local source/unit evidence is not cross-worker Firestore transaction, Android, notification delivery, or full workflow acceptance. `INT-004` and `GAP-025` remain NOT_STARTED. |
| `MSG-001`, `FULL-052/053`: OTP/SMS and dispatch-window fallback | `functions/src/messaging/*`, UgaText adapter and sweep; Android notification/callable sources | Backend unit/callable tests are part of the local pass; `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` says real SMS test is **NOT SENT** and awaits explicit approval. | No SMS/OTP reached a handset, no provider credential was exercised, and no message delivery is claimed. `MSG-001` remains VERIFICATION_PENDING. |
| `PAY-001`–`PAY-005`, `FULL-001`–`FULL-020`: collection, escrow, refunds, payout and fee accounting | `functions/src/paymentContract.ts`, `collectionEvidence.ts`, escrow/refund/payout modules and `functions/src/index.ts:2404-2417,12579-12614`; Android stub at `FirebaseService.kt:6029-6046` | Payment unit/callable tests are included in the 3,266 local pass. CI declares a separate 312-test handler emulator suite, not run here. | Tests exercise local logic/fakes. Hard-coded server gates and Android fail-closed stubs mean no payment capability or provider verification is accepted. |
| `REM-082`, `REM-034/035/038`, `SCN-003`: cross-device SOS, operator queue, real alert/escalation | Android `SkillsExchangeViewModel.kt:2553-2616`, `FirebaseService.kt:3952-3965`, `AdminSosDeskSheet.kt:79-82`; Functions SOS callables/triggers | SOS unit tests are in Functions tests; 7 SOS-trigger emulator tests are declared/pinned separately. | Source merges local incidents with an audited server read and surfaces read failure as a warning rather than all-clear. This does not prove alert delivery, staffed response, device UI, deployment, or field drill. |
| `ADMIN-001`, `GAP-016`, `REM-132`: operator review and ticket actions | `admin-dashboard/src/firebase/adminApi.ts:3-50` exports only `getAdminAccess` and `getOperatorDashboardQueue` reads; `App.tsx` presents safe/read-only states. | Dashboard tests are documented in traceability; not run in this audit. | Queue/API foundation is not an approved operational console: no decision, activation, settlement, or ticket-update callable is wired. `ADMIN-001` remains UNVERIFIED and `REM-132` remains IN_PROGRESS. |
| `SAFETY-012`, `INT-011`, `FULL-046/047`: retention and legal holds | `functions/src/retention.ts:119-171`; sweep uses `RETENTION_POLICY`, while `LEGAL_HOLDS` is declarative and not consulted by the sweep | Local Functions retention tests run within the 3,266 pass; no emulator or legal review was run. | A concrete conflict remains: `reconciliation_reports` is purged at 400 days while declared in a 2,555-day financial hold; the hold metadata does not prevent the purge. Do not claim seven-year retention. |

The traceability guard validates IDs/table structure, section coverage, and referenced-path existence. It is valuable static hygiene, **not** proof that every acceptance criterion has a passing test or that each source path is on the deployed user workflow.

## E. End-to-end workflow assessment

| Workflow | Source-level result | Acceptance result |
|---|---|---|
| Account creation, sign-in and session restoration | Authentication/onboarding paths and phone/Google auth modules exist. | No clean-install handset journey, real OTP, account recovery, or production Firebase session was run. `MSG-001` is still open. |
| Worker KYC and guarantors | Submission, canonical review, guarantor intake/review, status reads, and activation checks exist in source. | No Storage emulator, real account, reviewer authorization, real KYC decision, or full submission→review→worker readback was performed. `SEC-003`, `GAP-002/003/006` remain open. |
| Training and activation | Worker module UI exists; local module notes are not trusted completion. Server status is authoritative. `reviewWorkerTraining` permits CHANGES_REQUIRED but refuses APPROVE until a trusted course/attendance evidence source is configured. | The approval path required to activate an operational worker is deliberately unavailable on current evidence. No training certificate or activation was created. |
| Provider discovery | Authenticated paged public-directory source and profile callables are wired to provider tab/search/map. Map pins are created from current, opted-in coarse public map fields. | No real consented supply cohort, deployed read, app build/device test, or Kira/Kampala field confirmation. Legacy Room cache and old components remain in source; `ProviderListContent` appears only as a declaration with no call site found in `app/src/main/java`. The home-search count still reads the Room list (`MainScreen.kt:682-690`) while directory results use the public callable. These are source integration caveats, not runtime observations. |
| Job posting, quote, dispatch and acceptance | Posting validates district and only supplies coordinates when a real current location fix exists (`SkillsExchangeViewModel.kt:2044-2089`). Matching modules, sweep, and transactional `acceptDispatch` exist. | No real resident/worker journey, emulator transaction race, map/location permission flow, or end-to-end quote→accept test on devices. Open `FULL-021`–`FULL-025`, `INT-004`, `GAP-025` remain open. |
| Work proof, status, chat and notifications | Job-status, chat, photo, PIN, messaging, queue, and offline outbox source/tests exist in varying stages. | No device chat/photos, push/SMS receipt, network-recovery rehearsal, or actual dispatch contact was executed. A stored notification/test fixture is not delivery evidence. |
| SOS, incapacity, dispute and support | SOS queue source merges Room/server snapshots; server queue failure remains visible as a warning. Incident/appeal/support callables and audit paths exist in source. | No staffed operator desk, no response rota, no real SOS alert/FCM/SMS delivery, no independent operator decision, and no field escalation drill. Dashboard has only read APIs. |
| Payment, cash agreement and refund | Payment contracts and fail-closed paths/tests exist. The payment gates are off; `CASH_SETTLEMENT_ACKNOWLEDGED` records agreement only. | No collection, cash verification, escrow, refund, payout, fee collection, or financial record reconciliation was attempted. |
| Account deletion and retention | Account erasure, UID fencing, and retention source/tests are present. | No live deletion/hold race, production purge, legal retention approval, or restore test was run; the `reconciliation_reports` policy conflict remains. |

No complete workflow in this table is considered accepted solely because its code or unit tests exist.

## F. Integrations and system boundaries

### Android ↔ Functions ↔ Firebase

- `FirebaseService` makes callable calls for the new public provider directory and profile, and `SkillsExchangeRepository`/`SkillsExchangeViewModel` pass typed pages into the UI. The provider tab and search use the server page state. Map marker code uses only the public map projection (`InteractiveMapView.kt:189-215,237-254`), not stored Room coordinates.
- The legacy Room feed remains: `SkillsExchangeRepository.providers` uses `ServiceProviderDao.getApprovedProviders()` (`SkillsExchangeRepository.kt:130-135`; `Daos.kt:17-25`). It excludes `prov_1`–`prov_8`, but its cached `kycStatus` is not current server approval. `MainScreen` still collects that feed and passes it to legacy map parameters, while public entries have their own path. The DAO comment saying “No fresh shared provider directory is wired yet” is stale against the current callable/UI source.
- The future-dated readiness document and the legacy DAO comment claiming no shared directory read are stale against current callable/UI source. Correct source statement: **a bounded public-directory read is wired in source; real cohort, deployment, device, current data, and field acceptance are unverified.** The PRD statuses are left unchanged.

### Admin and operator surfaces

- The separate web engineering prototype uses the server for access and queue reads. `AdminApi`’s closed callable-name type is only `getAdminAccess`/`getOperatorDashboardQueue`; it has no decision/activation/settlement/ticket-update calls. The prototype is not an approved or deployed operational portal.
- D-87 records a separate web operator surface as the selected direction, but architecture/access approval, named operator authorization, provisioning, and operational use remain outstanding. Android is customer/worker-only; no native operator destination is treated as a substitute.

### Configuration and deployment

- `.firebaserc` maps `default` and `production` to `skills-exchange-f9189`; `staging` is a separate configured alias, `skills-exchange-staging-6b2d`. An alias is not proof that the staging project is provisioned or deployed. `docs/ops/DEPLOY_AND_ROLLBACK.md` records staging as “configured, not provisioned” and the rollback drill as not run.
- `firebase.json` declares Firestore rules/indexes, Storage rules, Functions predeploy build, and local emulator ports. Configuration does not show live project state.
- `.github/workflows/deploy.yml` is manual-dispatch only, defaults to staging, and requires a separate production confirmation. The workflow structure guard passed; this audit did not invoke it or deploy.
- No `java`, `javac`, `gradle`, `firebase`, or `adb` executable was available in the local environment. This audit did not run a Rules/handler emulator, Android build, or device test.

## G. Security, privacy, safety, and data governance

### Current static evidence

The following current-worktree checks **passed locally**: secret scan (no high-confidence credential pattern found); admin audit guard (17 mutating callables, 20 disclosing reads, 9 read-only callables, 53 admin-gated total); admin capability parity (26 server capability gates; no native operator destinations); dispatch/status agreement; Firestore rules-coverage mapping; PII-in-logs guard across 345 files; CI integrity guard (95 assertions); and workflow structural guard (3 workflows). These support source/static integrity only.

### Boundaries and unresolved controls

- Firestore rules tests are emulator tests and were not run here. The current declarations pin 246 total rule-suite tests (233 executable plus 13 gated Storage cases); static rules coverage does not prove deployed authorization. The Storage story explicitly remains open because behavioral Storage responses were not observed.
- Admin capability checks and audit writers are source-tested, but no actual operator role was provisioned or exercised against a live project. `GAP-006` remains VERIFICATION_PENDING; the dashboard cannot be used to perform review decisions.
- The server-owned public-provider projection is allowlisted and avoids exposing exact provider coordinates, phone/legal/KYC documents, reviewer identities, and job IDs; profile/map fields have opt-in/freshness logic. This is a source privacy property, not a deployed-data or device review. The independent legacy Room feed and its cached gate remain weaker and must not be presented as fresh public eligibility evidence.
- `EXEC-169` records unresolved enforcement semantics: legacy/dispute flag-only suspension mapping, expiry/appeal/reactivation, incident companion-write recovery/idempotency, and other consumer surfaces. D-88 limits canonical `accept_job` restrictions to dispatch discovery and final opportunity contact; it does not extend them to public directory, saved-worker, referral, or district-SMS surfaces. No reconciliation or policy change was run.
- Retention has a material category conflict. `RETENTION_POLICY` schedules a 400-day purge of `reconciliation_reports`; `LEGAL_HOLDS` separately declares a 2,555-day payment retention period and even lists that collection, but the sweep does not consult `LEGAL_HOLDS`. The code comments acknowledge the conflict. Legal-hold semantics and approved periods require owner/legal disposition before anyone claims the longer hold.
- No penetration test, real identity-provider verification, production claim inventory, or live security review was performed in this audit.

## H. Payment, external providers, and legal constraints

### Recorded payment decision and source gate

D-48 sets the recorded fee policy: customer platform fee 0%; worker commission 5% plus maintenance 5% on agreed labour; materials excluded; the combined 10% is rounded once under the recorded half-up rule. D-86 preserves that policy while deferring collection-provider requests, automated status verification, escrow/fund holding, refunds, and payouts for the pilot.

Current Functions source has `COLLECTION_REQUESTS_ENABLED`, `COLLECTION_PROVIDER_STATUS_QUERIES_ENABLED`, `OUTBOUND_PAYOUTS_ENABLED`, `REFUNDS_ENABLED`, and `VERIFIED_REFUND_STATUS_SUPPORTED` set to `false` (`functions/src/index.ts:12579-12605`). Collection initiation refuses at `2412-2417`; refund status stays in reconciliation while disabled (`4341-4343`). Android collection initiation returns `FAILED_PRECONDITION`, and old status handlers return `NEEDS_RECONCILIATION` with `escrowLocked=false` (`FirebaseService.kt:6029-6046`). These source safeguards and passing fake/unit tests do **not** authorize money movement.

`CASH_SETTLEMENT_ACKNOWLEDGED` is an agreement state, not a verified cash receipt and not proof that the platform collected its worker fee. Manual fee handling, disclosure, dispute evidence, and legal characterization remain unresolved. No provider API, real wallet, cash transaction, refund, payout, escrow, or fee collection was used or attempted.

### External and legal acceptance

- UgaText/FCM/OTP: source and tests exist, but `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` says the production SMS test is **NOT SENT** and awaits explicit approval. No real OTP/SMS/FCM delivery is claimed.
- Mobile-money providers: no sandbox or production call. A sandbox URL/test fake in source is not provider acceptance.
- Maps/AI: source configuration and code are not proof of live keys, quotas, geographic correctness, or handset behavior; no such integration was exercised here.
- Legal/privacy: no qualified Ugandan legal review, DPIA/registration evidence, published lawyer-reviewed terms/privacy acceptance, or regulatory/provider determination was supplied. Related open records include `GAP-022/023/024`, `SAFETY-004/012`, and `FULL-041/047`.

## I. Remaining work and release blockers

| Priority | Blocker | Existing PRD/execution references | Evidence needed before acceptance |
|---|---|---|---|
| 1 | Resolve chronology and record integrity without changing story status: completed-list mismatch; `GAP-002/003` cycle; correct 67-vs-83 dependency count reporting; distinguish the register’s cross-cutting 169th item from PRD stories. | PRD metadata; `GAP-002/003`; execution register snapshot | Owner-reviewed reconciliation plan and corrected derived reports; no guessed edge or status update. |
| 2 | Prove private identity storage and KYC submit→review→worker readback using an isolated environment. | `SEC-003`, `GAP-002`, `GAP-003`, `GAP-006`, `FULL-036/037/054/055` | Storage/Firestore emulator, Android test/build, synthetic account journey, role denial, audit failure/retry, and authorized reviewer operation. |
| 3 | Configure a trusted training/attendance evidence source or keep worker approval unavailable; distinguish the current training UI/schema from certification. | `TRAIN-002/003` (remain DONE, with recorded verification limits), `FULL-038` (IMPLEMENTING), `FULL-055` (TESTING) | Owner-approved evidence protocol, server verification, test coverage, and a real reviewer workflow; never accept self-declared module notes as completion. |
| 4 | Accept the real provider directory and local worker supply; separate public source from legacy cache surfaces. | `FULL-026`, `FULL-027`, `GAP-019`, provider T18/T19 | Consent and provenance for real workers, deployed public projection, supported Android build/device flow, empty/error/stale behavior, current eligibility/location, and field review. |
| 5 | Connect the complete job lifecycle under server authority, including dispatch, quotes, acceptance, messaging, work proof, and recovery. | `FULL-021`–`FULL-029`, `INT-004`, `GAP-025`, `GAP-019` | Emulator concurrency and integration tests plus Android/device run at a pinned candidate commit; no inferred successful dispatch or delivery. |
| 6 | Provide actual operator capability and staffed safety/support response; current dashboard is read-only. | `ADMIN-001`, `GAP-016`, `REM-034/035/038/082`, `REM-132`, `SCN-003`, `SCN-008` | Approved web architecture/access model, named/least-privileged operators, support/SOS rota and escalation, deployed portal and live queue/decision audit evidence. |
| 7 | Resolve retention/legal/privacy controls and the 400-day vs 2,555-day conflict. | `SAFETY-004/006/012`, `INT-011`, `FULL-046/047`, `GAP-023/024` | Owner/legal-approved category policy, actual hold enforcement, concurrency-safe deletion/hold behavior, retention tests and evidence of required legal review. |
| 8 | Establish safe project/release operations and recovery. | `GAP-001`, `GAP-018/019`, `FULL-048/049/050`, `REM-009` | Provisioned isolated staging, exact-commit CI, Android artifact/signing, Rules/handler emulator, device acceptance, deploy verification, backup/restore and rollback drill. |
| 9 | Keep all payment functions off unless scope and independent authorization change. | D-48/D-86, `PAY-005`, `FULL-001`–`FULL-020`, `FULL-051`, `FULL-056`–`FULL-061`, `GAP-007`, `GAP-021/022/026` | Separate owner/legal/provider decisions, real provider sandbox evidence, reconciliation/idempotency and authorization acceptance, and a distinct deployment approval. Current audit grants none. |

The execution register is an evidence index, not the work-status authority. Its next ordered item is `EXEC-108` for a local-only `FULL-001` canonical payment-contract/reader audit, preserving the no-money boundary. `EXEC-169` stays OWNER_DECISION_REQUIRED. Do not reconcile records or change PRD statuses as a shortcut to closing these blockers.

## J. Recommended execution order

This order is a dependency-aware work plan, not a schedule or release authorization.

1. **Preserve this NO-GO and the hard payment gates.** Do not deploy, contact providers, reconcile live records, activate workers, or claim an operational dashboard. Keep all PRD statuses unchanged.
2. **Use corrected parsers for derived inventory.** Carry forward 403/235/168, 385 edges, 83/85 dependency split, one `GAP-002 ↔ GAP-003` cycle, and the 113-vs-235 completed-list mismatch. Have the owner decide how to reconcile metadata; do not edit history by inference.
3. **Perform the next bounded local-only work slice, `EXEC-108` / `FULL-001`.** Trace payment contracts, source writers/readers, legacy formats, and fail-closed behavior; add regression evidence only if appropriate. Do not enable a gate or call a provider. Keep `EXEC-169` OWNER_DECISION_REQUIRED pending explicit owner disposition.
4. **Resolve prerequisite policies before operational code changes.** Obtain explicit decisions on trusted training evidence, operator roles/provisioning, legal/privacy/retention, SOS/support staffing, directory consent/location, and the pilot’s no-money/cash-fee treatment. Preserve D-86 unless separately amended by authorized decision.
5. **Provision a genuinely isolated staging environment and toolchain through an owner.** Confirm project identity/separation, least-privilege service account, test accounts, required secrets, Java/Android SDK/Firebase tooling, and test-only provider configuration. Do not use the production/default alias as staging.
6. **Run security and backend integration gates in staging/emulators.** Exercise Firestore/Storage rules, callable/handler emulators, races, audit failures, KYC submissions/reviewer denial, and public-directory freshness/consent. Keep the Storage tests’ pre-rule emulator failure visible; do not report them as passing behavior.
7. **Build and verify the Android app on a pinned commit.** Run Kotlin/Robolectric/Compose/instrumentation as available, install on supported devices, test sign-in, GPS-denied/manual-location, KYC, training state, directory/search/map, chat/photos, offline recovery, and server-read warnings. Verify the UI never represents local cache or a failed read as current/clear.
8. **Run a supervised no-money connected lifecycle only after the above gates.** Use consented synthetic/staging accounts and a real test worker cohort; observe post→dispatch→quote→accept→work→proof→cash-agreement disclosure→completion, plus SOS/support failure paths. Do not collect, escrow, refund, or pay money under the present decision.
9. **Close legal, operational, and recovery acceptance.** Confirm qualified review, privacy/retention obligations, named support/safety operations, monitoring, incident response, backup/restore and rollback. Then have the authorized owner make a documented go/no-go decision from exact-commit evidence.
10. **Only consider a separate financial pilot after a new authorization.** It requires provider-specific sandbox acceptance and legal/operational approval, independent of this report; feature gates remain false meanwhile.

## K. Final readiness conclusion and evidence ledger

### Conclusion

**NO-GO.** The worktree passes the local Functions build, lint, and Node unit/callable suites listed below, and the static source/inventory guards pass. These establish useful code and repository integrity signals. They do not establish that Firebase rules/functions are deployed, Android compiles or works on a device, a worker is verified and activated, SMS/OTP reaches a phone, a local provider cohort exists, an operator is staffed, money moves safely, or legal/field acceptance has occurred.

The repository’s own PRD project readiness text is already NO-GO on available evidence. This audit reaches that result independently from the present source, test, environment, and operational boundaries. No readiness upgrade or PRD status change is made.

### Checks actually run in this audit

| Command/check | Result | What it establishes—and does not |
|---|---|---|
| `npm --prefix functions run build` | **PASS** | TypeScript build for current dirty worktree; not deployment or Firebase runtime. |
| `npm --prefix functions run lint` | **PASS** (`--max-warnings=0`) | ESLint for Functions source; not app build or runtime. |
| `npm --prefix functions test` | **PASS: 3,266 passed; 0 failed, cancelled, skipped, or todo**; freshness check passed | Local Node unit and callable tests (`2,499` pure-core + `767` callables). Uses local code/fakes; no emulator, provider, handset, or production evidence. |
| `scripts/check_story_status.mjs` | **PASS** | 403 stories, one status vocabulary, evidence/reason invariants, task-list parity. |
| `scripts/check_continuous_execution_register.mjs` | **PASS** | 403 PRD IDs, 168 tracker slices, 385 dependency references with one cycle component preserved, 169 execution items. |
| `scripts/check_test_registration.mjs` | **PASS** | Test-file ownership, suite scope, CI registration and coverage-set wiring. |
| `scripts/check_suite_counts.mjs` | **PASS** | CI pins/declarations match: 3,266 combined Node tests, 767 callable subset, 312 handler-emulator test cases, 7 SOS-emulator test cases, and 233 Firestore Rules cases configured to execute (246 total with 13 Storage cases gated). These emulator suites were not run here. |
| `scripts/check_traceability.mjs` / `scripts/check_story_coverage.mjs` | **PASS** | 86 requirement rows (2 without an automated test); 403 stories across 34 areas. Structural mapping, not runtime acceptance. |
| Secret, admin-audit, capability-parity, dispatch/status, Rules-coverage, and PII-log guards | **PASS** | Static results: no high-confidence secret patterns; 17 mutating / 20 disclosing-read / 9 read-only admin callables; 26 capability gates; PII guard scanned 345 files. No live authorization/deployment claim. |
| `npm run guard` / `npm run guard:workflow` | **PASS** | CI integrity: 95 assertions; 3 workflows structurally parsed. Not a CI run or deploy. |
| `git diff --check` | **PASS** | No whitespace errors in the existing diff at check time. |

### Not performed / not established

No Firestore, Storage, Auth, Functions-handler, or SOS-trigger emulator was run; no Android/Gradle build, JVM/instrumentation run, emulator/device test, browser/staging acceptance, Firebase/Vercel deployment, real SMS/OTP/FCM/Maps/AI/provider call, legal or regulator review, real worker/customer journey, account activation, data reconciliation, refund, payout, cash collection, or money movement was performed.

**Audit artifacts and index update:** `docs/triage/SKILLS_EXCHANGE_AUDIT_2026-11-24.md`, `docs/triage/SKILLS_EXCHANGE_AUDIT_CRITERION_TRACE_2026-11-24.csv`, and the registration row in `docs/DOCUMENT_MAP.md` are the only additions/edits made for this audit. The CSV is a normalized PRD trace index, not independent criterion acceptance evidence.
