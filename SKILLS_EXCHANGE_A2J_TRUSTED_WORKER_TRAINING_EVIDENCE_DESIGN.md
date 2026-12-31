# A2-J — Trusted Worker Training Evidence System: Technical Design

**Prepared:** 2026-11-24
**Branch:** `arena/15535ed2-skills-exchange`
**Status:** design-only proposal; no implementation, policy approval, training authority, service eligibility or pilot approval is created by this document.

> **Decision boundary.** Preserve the existing fail-closed controls. Do not fabricate or backfill attendance, assessment, completion, experience or credential evidence; approve a worker; activate an account or service; weaken KYC/guarantor requirements; adopt the draft 80% thresholds; or treat any of the 14 Layer-C services as pilot-approved. This A2-J task changes no application source, rules, data, PRD or activation state.

## 1. Executive design

Build a server-authoritative, versioned evidence ledger that records **who attended and was assessed, by whom, against which approved course/module/rubric versions, and for which exact service**. The ledger must keep internal training separate from prior `EXPERIENCE`, external qualification/legal dispositions, service eligibility, KYC, guarantor review and global worker activation.

The proposed technical shape is:

1. Immutable approved course-version manifests, with separately versioned item banks, answer keys, rubrics, critical checkpoints and language forms.
2. Server-recorded attendance tied to an authenticated worker UID, approved module version, session and authorized instructor; worker acknowledgement is not the recording authority.
3. Item- and checkpoint-level assessment attempts, with a server-computed score where possible, an explicit `PASS` / `FAIL` / `NOT_OBSERVED` per critical checkpoint, authorized assessor identity and an independent final review.
4. Append-only attempts, review, correction and appeal events, with a server-derived current projection for the worker–module and worker–exact-service pairs.
5. A separate, later service-eligibility decision that checks the exact job `serviceId` and all owner-approved prerequisites. It must not infer eligibility from a global `worker_training.status == COMPLETED` bit, taxonomy flags, a related service, or a course score alone.

**Current recommendation:** do not build a completion writer yet. First obtain owner and professional decisions in §8, then implement in the testable increments in §10. Until a trusted evidence source is approved, implemented and verified, the current `reviewWorkerTraining(APPROVE)` refusal and client-write denials remain in force.

## 2. Inspection findings and design consequences

### 2.1 A2-B through A2-I material

- No standalone A2-B decision package was located in the inspected workspace. The repository-grounded `SKILLS_EXCHANGE_TRAINING_CATEGORY_AUDIT.md` says A2-B remains fail-closed: no approved service-specific curriculum, trusted training/attendance evidence, practical assessment standard or completion authority was found.
- The A2-C training category audit, A2-D alignment report, A2-E independent review, A2-F decision register/package, A2-G feasibility and safety validation, A2-H final decision package, and A2-I tracker/worksheet all preserve the same boundary: proposals are unsigned and unapproved; all 14 exact services remain separate design candidates; no worker, service, cohort or March 2027 pilot is approved.
- The current programme draft is **8 Layer A + 10 Layer B + 14 independent Layer C modules**. The printed 78 question prompts (75 marked critical), 122 checkpoint IDs, proposed 80% knowledge and 80/100 practical cuts, proposed initial attempt plus two reassessments, and all module boundaries remain drafts. An earlier six-module version remains unresolved.
- The assessment-standard draft and checkpoint register conflict over an unobserved critical item. A2-E/A2-G recommend that a valid observed unsafe response is `FAIL`, while a missing/invalid opportunity is `NOT_OBSERVED`; `NOT_OBSERVED` blocks a pass but is not itself a learner-fault finding. That reconciliation is also **unapproved**.
- None of the 14 catalogue `qualExpected = EXPERIENCE` values is verified work history or a qualification. No approved per-service experience-evidence method, authorized instructor/assessor roster, calibration study, production item bank, trusted attendance store, retention schedule or per-service eligibility workflow was found in the reviewed materials.

### 2.2 Existing backend and security boundary

| Current source | Observed behavior | Design consequence |
|---|---|---|
| `functions/src/index.ts` — `getMyWorkerTrainingState`, `requestMyWorkerTrainingReview`, `reviewWorkerTraining` | The authenticated worker UID is server-derived; the review request accepts no module results or completion claim; KYC must be approved; review can request changes, but `APPROVE` is refused until a trusted course and attendance evidence source is configured. | Preserve these handlers and the approval refusal until a separately authorized migration has a real evidence contract, trusted writer, audit and tests. Do not treat a free-text reference as evidence. |
| `functions/src/index.ts` — `setWorkerActivationStatus` | Activation is a separate operator action and transaction requiring `worker_kyc.status == APPROVED` and global `worker_training.status == COMPLETED`. | Keep global account activation separate. A future exact-service training pass must not write or imply global completion. |
| `firestore.rules`, `/worker_training/{userId}` | Owner/`canReadKyc()` read only; all client create/update/delete are denied. | Keep client writes denied. Do not reuse `canReadKyc()` as the authorization model for detailed training/assessment evidence. |
| `functions/test/callables/trainingAuthorityFlow.test.mjs`, `rules-test/firestore.rules.test.mjs` | Existing tests cover owner-scoped status, rejection of user-supplied completion, the `APPROVE` refusal, KYC prerequisite, idempotent request and denied direct client writes. | Extend these contracts rather than weaken them; add separate tests for new evidence APIs and data. |
| `functions/src/adminRoles.ts`, `functions/src/admin.ts` | The current capability set has no scoped training instructor, assessor, final-review or appeal capabilities. Existing training review uses `verification.review`. | A new training role/authorization model and its grants must be explicitly decided; KYC review must not automatically authorize assessment or access to detailed performance records. |

### 2.3 Android and current test boundary

- `app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt` displays three local study-note modules. `WorkerTrainingEntity` in `data/db/Entities.kt` and `WorkerTrainingDao` in `data/db/Daos.kt` hold local progress fields, including a local status and completed-module CSV. These are not attendance or assessment evidence.
- `FirebaseService.kt`, `SkillsExchangeRepository.kt`, `SkillsExchangeViewModel.kt` and `WorkerTrainingStatus.kt` already provide an authenticated server-status read, review request and fail-closed server-state parsing. The profile `trainingCompleted` cache is updated only after a current server observation. Preserve that boundary. Do not make local Room fields authoritative or cache a local `PASS` as an eligibility grant.
- Existing regression coverage includes `WorkerTrainingStatusTest.kt`, `TrainingAuthorityComposeTest.kt`, `CallableContractTest.kt`, `NoLocalPrivilegeGrantTest.kt`, `SecurityRulesInvariantsTest.kt` and `trainingAuthorityFlow.test.mjs`. The Android client currently has no trusted instructor/assessor evidence-capture workflow.

### 2.4 The exact-service enforcement blocker

The current job and eligibility paths do not carry a canonical exact service ID end to end:

- `JobPostEntity` has `category` but no `serviceId`; `SkillsExchangeRepository.addJobPost` and `FirebaseService.syncJobToFirestore` write `category`.
- `functions/src/quoteWorkflow.ts` checks activation/KYC and a family/category licence gate. It does not load an exact `srv_...` result. Its eligibility is rechecked at quote submission and acceptance, but only using current fields.
- `functions/src/matching/eligibility.ts`, `matching/acceptanceEligibility.ts`, `matching/dispatchRunner.ts` and the `dispatchPorts()` adapter in `functions/src/index.ts` use category/skill-family matching, not a worker–service evidence record.
- The service taxonomy is currently in Android `ServiceTaxonomy.kt`; no canonical server-side 125-service catalogue was located in the inspected Functions sources.

Therefore **an exact-service eligibility gate cannot safely be wired yet**. First establish a canonical `serviceId` on each new job and a validated server-side mapping. Unknown or legacy jobs without a trustworthy exact ID must not be guessed from category, free text, family or a display label. A worker’s `primarySkill`/`skillsCsv` and category flags do not establish an exact-service pass.

### 2.5 Privacy and change-control observations

- The assessment standard describes a proposed record model, not a deployed schema. It recommends avoiding duplicated NIN/KYC documents and raw audio/video/images by default.
- A2-G/H identified unresolved retention and rights inconsistencies: `accountDeletion.ts` removes current worker training and identity-related records; `subjectExport.ts` explicitly omits identity/training records; `retention.ts` distinguishes declarative legal holds from the active sweep. No retention period is endorsed by this design.
- Adding training evidence without resolving access, correction/appeal, account deletion, export, legal holds, storage and retention would create an ungoverned personal-data store. No evidence should be collected until those decisions and code paths are reviewed together.

**Inspection limitation:** the checkout was already extensively modified/untracked. These observations describe the inspected working tree, not a deployed release. No application tests were run for A2-J; no source or rules were edited.

## 3. Proposed evidence contract (logical schema, not an approved Firestore schema)

All names and fields below are design candidates. Final collections, roles, field vocabulary, retention and access need owner, privacy/security and engineering approval before implementation.

### 3.1 Versioned curriculum and authority records

| Logical record | Minimum contract | Integrity rule |
|---|---|---|
| `training_program_versions/{programVersionId}` | Programme ID/version; module manifest; each module ID/version; layer; exact `serviceId` for Layer C (none for common A/B); content digest; objective, item-bank, answer-key, rubric, critical-checkpoint and language-version references; approval state; approvers/review references; effective/superseded version. | Draft content may be edited only through an authorized workflow. Publishing freezes that version. Any material edit creates a new version and digest. A retired version remains readable for historical decisions but cannot accept a new attempt. No version is marked approved until its owner/professional gates are recorded. |
| `training_authorizations/{staffUid}` plus immutable authorization events | Auth UID; active/revoked state; role; permitted action; exact module IDs and, for Layer C, exact service IDs; competence/authorization reference; effective/expiry dates; authorizing reviewer; conflict/recusal state. | Check authorization on every write, not only when a screen opens. Role membership alone is insufficient for exact C assessment. Store references to approved competence evidence, not duplicate identity documents. Revocation is an appended event. |

**Version policy:** every attendance and attempt references the exact approved programme, module, question-form, rubric and language version used. Never rewrite historical course content or silently re-score a past result after an update. The owner must decide whether an update requires refresher training/reassessment or whether a prior result remains valid; no automatic expiry period is assumed.

### 3.2 Attendance records and recording authority

Candidate structure:

- `training_sessions/{sessionId}`: approved programme/module version, exact service ID when applicable, session date/time/time-zone, server-recorded start/end, delivery mode, language/translation version, interpreter UID where used, authorized instructor UID and authorization-version reference, and session state.
- `training_sessions/{sessionId}/attendance/{workerUid}`: worker UID; module/service/version binding; attendance disposition; actual participation/activities confirmed by the instructor; make-up session reference where applicable; instructor UID and server timestamp; worker acknowledgement/dispute timestamps; correction-event reference.

Rules:

1. The server derives the instructor from Firebase Auth and verifies active, session-scoped authorization. The server derives/binds the worker UID from the signed-in worker for worker-initiated enrollment; when staff select a participant, the callable validates that UID against the assigned session and records the staff actor separately.
2. Only an authorized instructor/attendance recorder may attest presence or make-up participation. A learner may acknowledge or dispute the record but cannot write `PRESENT`, `COMPLETED`, session time, instructor identity or a completion flag.
3. Record server-controlled times and the approved module/session version. Do not infer attendance from elapsed time, videos, local ticks, screenshots, GPS, an email, a spreadsheet or a later assessment.
4. Attendance is necessary but never proves knowledge, practical skill, prior experience, legal clearance or service eligibility. A failed setup or missing interpreter is a hold/new valid session, not fabricated presence or learner failure.
5. Minimize location data. A delivery-mode/location reference is enough unless a separately approved operational purpose requires more. Do not record audio/video by default.

Owner decisions still required: what participation constitutes attendance, whether acknowledgement is required, acceptable make-up equivalence, session duration rules, offline contingencies, and how to correct a disputed attendance record.

### 3.3 Assessment attempts and checkpoint outcomes

Candidate `training_assessment_attempts/{attemptId}` record:

- Server-generated attempt ID; worker UID; exact module and approved programme/module versions; `serviceId` for C; assessment kind (knowledge/practical); item-form or station/rubric version; attempt sequence and prior-attempt link; assessor UID and authorization reference; assessment time; language/interpreter/accommodation codes; and idempotency/request reference.
- Knowledge: item IDs/objective IDs; response mode; necessary answer/result evidence; points earned/possible; critical-item result per item; server-computed exact score. Keep answer keys private to the worker and never return them in a worker projection. The server validates item IDs/version and computes digital scoring from the approved key. Oral scoring remains human-entered evidence and requires independent review.
- Practical: station/setup version; inert equipment/PPE/conditions reference; rubric criterion points; each applicable critical checkpoint ID and `PASS`, `FAIL` or `NOT_OBSERVED`; objective observation note; safety stop; assessor authorization snapshot; and any separately approved evidence reference. Do not retain video/audio/photos by default.
- Record the approved rule/threshold version used to interpret the attempt. Do **not** hard-code 80% or 80/100 while those are unapproved. If the required approved assessment rule, course version, assessor authority or valid opportunity cannot be confirmed, the attempt cannot become a pass.

**Critical-result semantics proposed for owner/assessment approval:**

- `PASS`: the specified safe behavior was directly observed in a valid opportunity, without coaching.
- `FAIL`: a validly presented item/opportunity elicited a wrong/unsafe/out-of-scope action or response under the approved rubric. Stop the station when necessary and preserve the objective observation.
- `NOT_OBSERVED`: the item/behavior was not presented, the station/assessor/equipment failed, no valid opportunity existed, or a safety interruption prevented observation. It blocks a module pass and requires a valid new attempt; it is not itself a finding that the worker acted unsafely.
- A blank answer after a validly presented critical question must be treated according to the approved assessment rubric; the draft currently calls an omitted answer a failure. Do not relabel a valid opportunity as `NOT_OBSERVED` to avoid recording a failure, and do not label a failed station as worker `FAIL` merely because evidence is missing.

The standard’s draft overall vocabulary includes `NOT_ASSESSED`, `IN_PROGRESS`, `REASSESSMENT_REQUIRED`, `ASSESSMENT_PASS_PENDING_REVIEW`, `INCOMPLETE_OR_HOLD`, `UNCONFIRMED` and `INTERNAL_TRAINING_PASS`. These remain proposed, not deployed statuses. In particular, `NOT_OBSERVED` is an item/checkpoint result, not an overall training pass. Unknown, malformed, stale, inaccessible or contradictory evidence maps to hold/unconfirmed, never pass.

### 3.4 Independent review, retakes, reassessment and appeal

- Each attempt is sealed after submission. Corrections, invalidations, reviewer decisions and appeals are new append-only events with actor, server time, reason and links to the original record. Never overwrite a failed score or delete an attempt to make the latest state look better.
- The assessor records an attempt recommendation. A separate, authorized reviewer confirms the evidence and the final **internal** module/service outcome. The reviewer must not be the worker, the only assessor of the challenged attempt, or a conflicted person. A second exact-service reviewer is required for disputed or critical cases once the owner/professional standard defines the trigger.
- Retake limits, response times, remediation, parallel forms, fees and appeal rights are owner decisions. The proposed initial attempt plus two reassessments is not implemented policy. The attempt number is allocated/validated server-side against the approved policy; clients cannot reset it.
- A valid critical failure is not waived by an aggregate score, rating, supervisor request, customer urgency or appeal. An independent appeal may uphold the finding or identify an invalid process/evidence record and order a **fresh attempt**. If invalidated, append the reason and preserve the original; do not fabricate a missing score or directly convert the old failure to a pass.
- The appeal reviewer is separately authorized and independent of the instructor, assessor and original final reviewer. The appeal is about evidence/procedure; it cannot decide KYC, guarantor approval, prior experience, licence/legal scope or worker activation.

### 3.5 Worker/module and worker/service projections

Candidate server-derived summaries:

- `worker_training/{uid}` remains the existing **global/legacy account-training state** used by activation. Do not reuse it as a service result, auto-write it from a C pass, or seed it from Room/profile fields. Any future definition of how common A/B outcomes affect this legacy field requires explicit owner approval and a separately tested migration.
- `worker_service_training/{workerUid}/services/{serviceId}` is the internal training projection for one worker and one exact catalogue ID. It references the approved common A/B outcomes and the exact C module/attempt/reviewer decision. It has no family-level inheritance and does not mean a licence, `EXPERIENCE`, pilot approval or eligibility.
- `worker_experience` and external credential/legal dispositions are separate worker–service records with their own owner/professional review authority. Keep `self-reported`, `reviewed` and `verified` concepts distinct. An unknown legal requirement must remain unresolved, not become “not required” because a platform family gate is absent.
- `worker_service_eligibility/{workerUid}/services/{serviceId}` is a later derived decision only after D15 is approved. It references each applicable gate and a versioned eligibility policy. Missing, expired, disputed, stale or unconfirmed evidence yields hold. It is not written by attendance or assessment callables.

All summaries are server-generated. Workers receive a minimal owner-scoped projection; staff receive only the data their assigned role requires. No client directly reads/writes the raw question bank, answer keys, authorization evidence or another worker’s records.

## 4. Version, integrity, authorization and audit rules

1. **Authenticated identity:** worker, instructor, assessor, reviewer and appeal reviewer are bound to Firebase Auth UIDs. Never accept display names, phone numbers or caller-selected UIDs as identity proof. A staff call targeting a worker must validate the actor’s active scope and log both actor and subject.
2. **Exact scope:** common A/B module IDs are shared only where the approved programme says so. Every C attempt and outcome includes one exact `srv_...` ID. A sibling in the same skill family is a different result.
3. **Role-scoped operations:** candidate capabilities are `training.program.manage`, `training.attendance.record`, `training.assessment.record`, `training.result.review`, `training.appeal.decide`, and narrowly scoped evidence-read capabilities. Names/grants are proposals only. Do not grant these through `verification.review` or `kyc.document.read` by default. The accountable owner/security engineer must define role grants, external instructor provisioning, scope, recusal and revocation.
4. **Server-only writes:** new evidence and projections are writable only through authenticated, capability- and scope-checked Functions. Firestore client create/update/delete remain denied for all such collections, including for admin clients. The worker app never submits a completion status or trusted score.
5. **Transaction and audit:** use Firestore transactions/compare-and-set for an attempt submission, independent decision, summary update and required audit record. Use the existing `recordAdminDecision(..., transaction)` path or an approved equivalent so the authoritative state and audit commit together; a failed audit must abort the decision. Use append-only `create` semantics for evidence events and decision history. Do not store full answers, IDs or customer media in the general admin audit trail.
6. **Idempotency and concurrency:** authenticated request IDs make safe retries idempotent. Concurrent session closure, assessment submission, review, appeal and authorization revocation must not create two final decisions or silently overwrite one. A stale client refreshes the server projection; it does not retry by inventing a new outcome.
7. **Version binding:** the server validates the course, module, question form, rubric, critical checkpoint and language versions at write and final-review time. A draft, retired or unknown version cannot pass. Content digests detect changed payloads; a changed digest requires a new version and approval.
8. **No implicit migration:** existing global `COMPLETED`, profile booleans, local ticks, screenshots, legacy notes or historical admin free text are not evidence to backfill per-service outcomes. No bulk migration should create passes. Existing rows stay under the current rules until separately reviewed.

## 5. KYC, guarantors, experience, credentials, activation and eligibility

| Decision/gate | Contract and current boundary |
|---|---|
| KYC / identity | The existing training review request currently requires `worker_kyc.status == APPROVED`. Preserve that prerequisite where applicable and recheck server-side at each approved downstream decision. Training evidence stores a reference to the KYC decision, not NIN, ID images or duplicated identity fields. A training pass cannot approve KYC. |
| Guarantor approval | The repository has a separate guarantor submission/review flow and mirrors a status onto KYC, but the inspected training request and activation transaction do not directly require a guarantor approval. The owner must decide whether guarantors are required before training enrolment, activation, service eligibility or more than one gate. If required, use the authoritative server-owned guarantor decision at the selected gate; missing/pending/rejected/unconfirmed remains blocked. Never infer guarantor approval from KYC approval. Do not change the dependency in this task. |
| Internal course | Record Layer A/B module results and the exact requested C result against approved versions. Internal completion is not prior work, legal clearance, credential, per-service eligibility or activation. |
| `EXPERIENCE` | The catalogue value is metadata only. An owner must define acceptable evidence, alternatives, recency and verification vocabulary per exact service; a training practical, attendance, review score or adjacent service cannot satisfy it. |
| External qualification/legal scope | A competent Ugandan legal adviser/relevant authority and exact-service professionals determine any applicable credential, permit, sanitation, waste/water/environmental, safeguarding, privacy or venue requirements. The five-family platform licence list is not legal completeness; no key in it does not prove an exemption. Store an explicit, sourced disposition separately. |
| Global worker activation | Keep `setWorkerActivationStatus` as its separate, authorized global decision with current KYC and global-training prerequisites. Do not grant account activation because one service assessment passed. If the meaning/source of global completion changes, make that a separate, approved transaction and test change. |
| Per-service eligibility | A later server decision for one `serviceId` must check the exact current worker/service result plus all owner-defined KYC/guarantor, `EXPERIENCE`, external legal/credential, safety/operations and privacy gates. Recheck at every route that offers, contacts, accepts or assigns work. An `INTERNAL_TRAINING_PASS` is only one input. |

### Exact job identity must precede the gate

Before implementing per-service enforcement, add and validate a canonical job `serviceId` from the approved server-side catalogue. The current `category`/`skill` values are not a safe substitute. At a minimum, the design must cover:

- New job creation and storage: `app/src/main/java/com/example/data/db/Entities.kt` (`JobPostEntity`), `AppDatabase.kt` and `MoneySchemaMigration.kt` (current Room database version 37), `SkillsExchangeRepository.kt` (`addJobPost`), `SkillsExchangeViewModel.kt` (job-post call site) and `FirebaseService.kt` (`syncJobToFirestore`).
- Server validation and quote gate: a canonical server-side catalogue module, then `functions/src/quoteWorkflow.ts` on both quote submission and quote acceptance.
- Automatic dispatch and acceptance: `functions/src/matching/dispatchRunner.ts`, `matching/eligibility.ts`, `matching/acceptanceEligibility.ts` and the Firestore adapter/acceptance paths in `functions/src/index.ts`. The eligibility check must run before contact as well as before final acceptance; quote-only enforcement leaves a contact/offer bypass.
- Legacy jobs without a validated `serviceId`: refuse the exact-service route or hold for an explicit, authorized resolution. Never infer an ID from category, family, free text, title or display label.

Any deployment that turns on per-service decisions before these paths are covered is blocked. Existing category-level licence and KYC checks remain in addition to, not replaced by, the future exact-service result.

## 6. Privacy, access, retention and rights

- **Minimize:** store worker UID and decision references, not duplicate KYC/NIN/guarantor data. Store concise structured observations and score components only where needed. No customer photos, audio/video, location traces, raw portfolios or sensitive accommodation details by default. Any evidence attachment requires a separate purpose, consent/rights, path, access and retention review.
- **Separate access:** worker may read only their own result and appeal history; assigned instructor may see the assigned session roster; an assessor may see only the exact authorized attempt; a final reviewer sees the evidence needed for review; an appeal reviewer is independent; privacy/security/records roles are separate. Training read access must not imply access to KYC images or all worker verification records.
- **Audit reads and writes:** record privileged access and all decisions with actor, purpose, target, timestamp and outcome using the repository’s approved sensitive-access/audit mechanisms. Avoid logging raw answers or sensitive evidence in ordinary logs.
- **Correction and worker rights:** define how workers obtain their result, challenge attendance, correct factual errors, appeal a decision, receive an explanation and see the history. An administrative correction appends a correction; it does not erase the original decision.
- **Retention is unresolved:** before collection, privacy/data-protection and Ugandan legal review must specify purpose, lawful basis, retention per record type, deletion/pseudonymization, legal holds, backup behavior, export and account-closure treatment. Then reconcile `functions/src/retention.ts`, `accountDeletion.ts`, `subjectExport.ts`, `dataRights.ts` and their tests. Do not select or promise a five-, six- or seven-year period from the current documents alone.
- **Storage:** no new raw-media Storage path is needed for the proposed minimum model. If an approved evidence type later requires a file, use a dedicated private path and separately-reviewed `storage.rules` constraints; do not reuse `/kyc/`, `/guarantors/` or `/certificates/` as a shortcut.

## 7. What can safely be implemented without external approval?

**For this A2-J task, only this design document is in scope; no source change is permitted.** The absence of approved policy and external findings also means there is no safe production feature to enable now.

A separately authorized engineering task could, without deciding training policy, add or retain **characterization tests only** for existing invariants: `APPROVE` remains refused; worker/admin clients cannot write `worker_training`; local Room/profile state cannot establish server completion; activation still checks its current KYC/global-training gates. Existing tests already cover much of this. Such tests create no worker/evidence records and do not implement assessment outcomes.

Do **not** implement now: new training/assessment statuses; a training writer or completion authority; attendance/session records; staff capabilities or role grants; thresholds or critical-failure behavior; a result/eligibility screen that implies approval; a service allowlist or pilot gate; a job-to-service mapping; changes to KYC/guarantor/activation/quote rules; a data retention period; file uploads; or any fake fixture/production record representing a learner’s evidence. Those need the approvals in §8 and the later explicit implementation authorization.

## 8. Required owner and professional decisions

No owner or professional decision is inferred. Assign named accountable people, competence and review scope in a separate decision record before the corresponding code is authorized.

| Decision | Accountable owner decision | Required professional review / evidence | Blocks |
|---|---|---|---|
| Programme and course version | Approve/revise objectives, exact inclusions/exclusions, A/B/C mapping, course owner, version lifecycle and change/refresher policy. Reconcile the unresolved six-module history. | Training designer, product/operations, safety lead and exact-service experts. | Publishing a course version or scheduling delivery. |
| Item bank, rubric and thresholds | Approve result vocabulary, scoring, cut scores, rounding, criticality, non-compensation, number/form of items and how a missing response is scored. The draft 80%/80-of-100 proposals are not adopted. | Assessment/measurement specialist, accessibility and language reviewers, safety and exact-service experts. | Any official score or pass/fail outcome. |
| `NOT_OBSERVED`, holds and station validity | Resolve the draft contradiction and define valid opportunities, setup failure, stop/restart, interrupted attempt and observation evidence. | Assessment specialist, independent safety lead, worker-support/accessibility and records/privacy reviewers. | Recording critical checkpoints or an attempt disposition. |
| Attendance and trusted source | Define participation, time, session, make-up, worker acknowledgement/dispute and correction rules. | Training operations, records custodian, security/privacy and language/accessibility reviewers. | Collecting attendance or completion evidence. |
| Instructor/assessor/reviewer authorization | Define general A/B competence, exact-service C competence, scope, calibration, conflicts, renewal, revocation and separation of duties; appoint a roster. | Training owner, assessment/safety lead and competent exact-service reviewers. | Granting a staff write/review capability. |
| Retakes and appeals | Decide limits, remediation, parallel forms, timelines, independent appeal, invalidation and fee policy. | Training/operations, worker-support, assessment, accessibility and legal/privacy review as applicable. | Attempt counting and appeal outcomes. |
| `EXPERIENCE` policy | Define acceptable evidence, proportionate alternatives, verification, recency, reviewer and self-reported/reviewed/verified language for each exact service. | Product/business owner, exact-service evidence reviewers, privacy/legal review. | Any experience disposition or service eligibility. |
| Local legal/credential requirements | Determine exact-scope legal/permit/credential, privacy/media, venue, sanitation, environmental/water/waste and safeguarding requirements; record sources and limitations. | Qualified Ugandan legal adviser and relevant authorities, plus competent technical professionals. | External-requirement disposition or service/pilot go/no-go. |
| KYC/guarantor dependency | Decide whether approved guarantors are required before training, activation, service eligibility or more than one; settle authoritative data/status and review contract. | Verification owner, product, privacy/legal and backend/security engineering. | Any change to KYC/guarantor prerequisite enforcement. |
| Delivery model, staffing, languages, funding and schedule | Select realistic delivery modes, qualified facilitator/instructor/assessor capacity, session size, locations, language/accessibility coverage, funding and a schedule that includes assessment, review and retakes. No cohort date or cost estimate is a commitment. | Training operations, finance/procurement, safety/venue owners, worker-support/accessibility and qualified language providers. | Scheduling or funding delivery; a missing resource means defer, not reduce the required evidence or safety controls. |
| Per-service scope, eligibility and pilot | Decide independently for each exact `serviceId` the task boundaries, required gates, eligibility decision owner, where checks run and any later go/no-go. Use the service-specific competence/review mapping in `SKILLS_EXCHANGE_A2I_OWNER_DECISION_TRACKER.md`; a family-level or adjacent-service reviewer cannot substitute. | Product/business and operations owners plus the named exact-service technical assessor, independent safety reviewer, qualified legal/credential adviser where relevant, privacy/rights reviewer and engineering/security. | Accepting a C module/station, enforcing eligibility or authorizing any service/pilot. |
| Privacy, access and retention | Approve purpose, lawful basis, least-privilege roles, worker rights, audit, retention/deletion, exports, legal holds, backups and any media use. | Data-protection/privacy professional, Ugandan legal adviser, security engineer and records custodian. | Any real attendance, assessment, reference or media collection. |
| Translation and accommodations | Select supported languages and equivalent oral/interpreted/translated modes; define non-coaching and accommodation record. | Competent translators/interpreters, independent bilingual review, assessment/accessibility and privacy reviewers. | Scored delivery in a language/mode not yet validated. |

## 9. Blockers and safe release boundary

### Blocking gaps before any evidence writer or completion decision

1. No owner-approved curriculum/version, assessment item bank, scoring rule, critical-checkpoint set or `NOT_OBSERVED` semantics.
2. No trusted attendance store, assessor/instructor authorization registry, independent final reviewer process or training-specific capability grants.
3. No approved experience-evidence method for any of the 14 exact services, no service-specific legal/credential disposition and no confirmed safety/operational routes for their proposed task scopes.
4. No resolved KYC-to-guarantor policy dependency. The current paths do not establish that approved KYC means approved guarantors.
5. No reviewed privacy/retention/deletion/export/correction contract for the proposed evidence. Current repository statements and active paths are not fully aligned.
6. No exact `serviceId` on the current job schema or canonical backend mapping. Current quote/dispatch matching uses category/family fields.
7. No tested exact-service gate at quote submission, quote acceptance, dispatch/contact, dispatch acceptance and any manual assignment route.
8. No separate engineering authorization to change source/rules or store evidence.

### Release invariants

Any future release must demonstrate all of the following before a worker/service can rely on the evidence:

- A worker identity comes from Firebase Auth; an assessor/instructor is active and authorized for the exact version/module/service; the final reviewer and appeal reviewer are independent.
- Course/module/item/rubric/language versions are approved and immutable; missing, stale, draft, retired, malformed, contradictory or inaccessible evidence holds.
- Attendance is instructor-attested and worker-bound. No local tick, screenshot, free text or elapsed time can create it.
- Each required knowledge/practical component is present; each applicable critical checkpoint has a valid result; no aggregate score overrides a critical failure or missing evidence. Numeric pass rules are only those explicitly approved and versioned.
- `NOT_OBSERVED` blocks a pass without being recorded as observed unsafe behavior. A valid `FAIL` remains in history; an appeal cannot erase it.
- A C result for one `serviceId` does not pass another ID in the same family. All 14 existing candidates remain design-only until independent service decisions are made.
- KYC and any owner-required guarantor state are separately checked. `EXPERIENCE` and external/legal dispositions are separate from training. Account activation does not imply service eligibility.
- Exact `serviceId` is authoritative at every quote/dispatch/assignment path. Missing or unknown IDs fail closed.
- Client writes are denied; server decision + audit are atomic; duplicate requests are idempotent; all prior attempts and corrections remain inspectable under approved retention/access policy.
- Android shows only server-confirmed state. Offline, account-change, parse, callable, or authorization errors render `UNCONFIRMED`/hold, never a cached pass.

## 10. Small, testable implementation sequence (future authorization required)

This is a dependency order, not permission to start implementation. Each step has one reviewable acceptance boundary. Do not skip to service enforcement or enable any candidate service until all applicable later steps pass.

| Step | Scope and exact future source paths | Exact automated-test paths and exit criteria |
|---|---|---|
| **0. Freeze decisions and data contract — no code** | Resolve the open items in the existing `SKILLS_EXCHANGE_A2I_OWNER_DECISION_TRACKER.md` (retain its prior D01–D15 traceability), and record professional findings. Approve the schema, statuses, evidence policy, role matrix, privacy/retention and job `serviceId` source. Keep every service separate. | Named owners and qualified reviewers record dispositions, conditions and source/version/competence references in the existing decision record. If any required item is open, remain at design stage. |
| **1. Pure contract and result evaluator** | New `functions/src/trainingEvidence.ts`: validate approved version references, scope, attempt/result structure and state transitions using supplied approved policy; no Firestore or writes. New `functions/test/trainingEvidence.test.mjs`. Do not place an 80% default in code. | Test allowed/unknown versions, malformed and stale payloads, exact-service binding, duplicate checkpoint IDs, missing required evidence, all critical results, `FAIL` vs `NOT_OBSERVED`, score recomputation, policy-version selection and cross-service rejection. No worker records are created. |
| **2. Server-only records, roles, audit and rules** | New `functions/src/trainingEvidenceStore.ts`; wrappers/callables in `functions/src/index.ts`; approved capability/grant changes in `functions/src/adminRoles.ts`; audit action vocabulary in `functions/src/admin.ts`; explicit new collection rules in `firestore.rules`; indexes in `firestore.indexes.json` only for approved queue queries. Keep `reviewWorkerTraining(APPROVE)` blocked until the new path and migration are separately approved. New write callables must remain unexported or default-denied in deployed environments until the privacy/retention, rights, deletion/export and operational gates in Step 5 are implemented and verified; this step must not collect live learner evidence. | New `functions/test/callables/trainingEvidenceFlow.test.mjs`; extend `functions/test/callables/trainingAuthorityFlow.test.mjs`; `functions/test/adminRoles.test.mjs`; `functions/test/adminRolesWiring.test.mjs`; `functions/test/firestoreRulesRoleParity.test.mjs`; `functions/test/callables/adminAuditFailSafe.test.mjs`; extend `rules-test/firestore.rules.test.mjs`. Verify auth-derived UID, scoped roles, no self-review, idempotent/compare-and-set writes, atomic audit, immutable attempts, no client reads/writes to raw evidence and no status-to-activation side effect, using isolated test doubles only. |
| **3. Android worker and staff surfaces** | Worker projection/callable models in `app/src/main/java/com/example/data/remote/WorkerTrainingStatus.kt` and `app/src/main/java/com/example/data/remote/CallableContracts.kt`; calls in `app/src/main/java/com/example/data/remote/FirebaseService.kt`; orchestration in `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` and `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`; worker result UI in `app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt` or new `app/src/main/java/com/example/ui/components/TrainingEvidenceScreen.kt`; only if an in-app knowledge assessment is approved, add a version-bound form in new `app/src/main/java/com/example/ui/components/TrainingAssessmentScreen.kt` with server-issued items/submission and no answer-key or client-score authority. Practical performance remains directly observed by an authorized assessor, not self-certified on the worker device. Add a staff capture/review surface only after role decisions, e.g. new `app/src/main/java/com/example/ui/components/TrainingEvidenceOperatorSheet.kt`, wired in `app/src/main/java/com/example/ui/screens/MainScreen.kt` behind its exact training capability check (not merely the general admin-unlocked state). Keep `WorkerTrainingEntity`/local ticks non-authoritative; do not add a local completion writer. | Extend `app/src/test/java/com/example/data/remote/WorkerTrainingStatusTest.kt`, `app/src/test/java/com/example/data/remote/CallableContractTest.kt`, `app/src/test/java/com/example/data/NoLocalPrivilegeGrantTest.kt`, `app/src/test/java/com/example/ui/TrainingAuthorityComposeTest.kt`, `app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt`; add `app/src/test/java/com/example/ui/TrainingEvidenceComposeTest.kt`; if an in-app assessment is approved, add `app/src/test/java/com/example/ui/TrainingAssessmentComposeTest.kt`; if staff UI is built, add `app/src/test/java/com/example/ui/TrainingEvidenceOperatorComposeTest.kt`. Verify strict unknown/offline/account-change behavior, payload allowlists, no UID/status/score forgery or answer-key leakage, no local Room completion, own-worker scope, exact service labels and clear separation of training from eligibility/activation. |
| **4. Canonical job `serviceId` and all service gates** | Choose the catalogue source of truth before generating/mirroring `functions/src/serviceCatalog.ts`; the currently inspected catalogue is Android-side `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt`. Add exact `serviceId` selection at `app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt` (currently category-only), thread it through `app/src/main/java/com/example/ui/screens/MainScreen.kt` and `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`, then persist in `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `JobPostEntity` in `app/src/main/java/com/example/data/db/Entities.kt`, and the Firestore mirror in `app/src/main/java/com/example/data/remote/FirebaseService.kt`; add Room migration in `app/src/main/java/com/example/data/db/AppDatabase.kt` and `app/src/main/java/com/example/data/db/MoneySchemaMigration.kt` (currently database version 37). Add pure `functions/src/serviceEligibility.ts`; call it from `functions/src/quoteWorkflow.ts` on both submit and accept, plus discovery/dispatch/contact/accept paths in `functions/src/matching/eligibility.ts`, `functions/src/matching/dispatchRunner.ts`, `functions/src/matching/contactEligibility.ts`, `functions/src/matching/acceptanceEligibility.ts` and the corresponding Firestore adapters and callables in `functions/src/index.ts` (`acceptDispatch`). Audit any later manual-assignment path separately; the inspected `app/src/main/java/com/example/data/db/Daos.kt::assignProvider` DAO is explicitly marked uncalled, while quote acceptance and dispatch acceptance are active assignment decisions. | Add `functions/test/serviceCatalog.test.mjs` and `functions/test/serviceEligibility.test.mjs`; extend `functions/test/callables/quoteWorkflowFlow.test.mjs`, `functions/test/matchingEligibility.test.mjs`, `functions/test/matchingEndToEnd.test.mjs`, `functions/test/matchingDispatchRunner.test.mjs`, `functions/test/dispatchContactEligibility.test.mjs`, `functions/test/callables/dispatchCurrentEligibility.test.mjs`, and `functions/test/matchingAcceptance.test.mjs`; extend `app/src/test/java/com/example/data/db/DatabaseMigrationChainTest.kt`, `app/src/test/java/com/example/data/db/ServiceTaxonomyValidationTest.kt`, and `app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt`; add `app/src/test/java/com/example/data/JobServiceIdContractTest.kt` and `app/src/test/java/com/example/ui/QuickRequestServiceIdComposeTest.kt` for exact-ID selection, local entity/callsite mapping and mirror payload. Verify no ID/family fallback, same-family sibling denial, missing/unknown service denial, revocation/race rechecks and no dispatch contact before eligibility passes. **No service rollout until every path is gated.** |
| **5. Privacy, data rights and operational readiness** | Only after the privacy/retention gate in §8 is resolved, update `functions/src/retention.ts`, `functions/src/accountDeletion.ts`, `functions/src/subjectExport.ts`, `functions/src/dataRights.ts` and any approved dedicated `storage.rules` path. Add reviewer queue indexes/UI and worker correction/appeal access only as approved. | Extend `functions/test/retention.test.mjs`, `functions/test/callables/retentionSweep.test.mjs`, `functions/test/accountDeletion.test.mjs`, `functions/test/subjectExport.test.mjs`, `functions/test/callables/subjectExportFlow.test.mjs`, `functions/test/dataRights.test.mjs` and relevant Firestore/Storage emulator tests. Prove retention, deletion/holds, export, correction, access audit and no unintended media retention implement the same approved policy. |

**Build/release checks for the authorized implementation ticket:** Functions typecheck/build and focused Node tests; Firestore/Storage emulator rules tests; Android unit/Compose and Room migration tests; full affected Functions suite; quote/matching integration suite; privacy/retention/data-rights suite; static capability/audit/rules parity checks; independent security/privacy review. A passing test suite is necessary, not course, legal, safety or pilot approval.

## 11. Final disposition

A2-J produces a concrete design for versioned courses, trusted attendance, scoped instructor/assessor authority, item/module assessments, critical checkpoint semantics, immutable attempts, independent review/appeal, per-service outcome projection, privacy boundaries and the exact backend/Android/rules/test work needed next.

It does **not** establish an approved course, threshold, safe service scope, assessor, attendance source, `EXPERIENCE` policy, legal credential disposition, KYC/guarantor dependency, retention period, service eligibility or pilot. The live approval and activation paths remain fail-closed; no worker evidence was created; no source or test was changed or run. The next action is to resolve the owner/professional gates in §8 and authorize Step 1 as a separate engineering task.
