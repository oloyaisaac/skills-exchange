# Skills Exchange A2-F — Owner Review Package

- **Prepared:** 2026-11-24
- **For:** accountable product/business owner; training, operations, safety, service-technical, assessment, privacy, safeguarding, sanitation, environmental/wastewater, electrical/chemical and Ugandan legal reviewers.
- **Status:** **FOR DECISION AND PROFESSIONAL REVIEW ONLY.** This package is not curriculum approval, legal advice, a qualification, authority to deliver a cohort, service permission, pilot approval, worker completion or activation.

> **Scope constraint carried forward:** all 14 services remain in the design pool; live/pilot activation is a separate exact-service decision. Preparation does not permit delivery. No service is automatically approved for March 2027. Assessment results do not transfer across services.

## Executive summary

A2-F turns the current training drafts and A2-E checkpoint register into 15 explicit owner decisions. The current programme proposes 8 Layer A modules (420 min), 10 Layer B modules (480 min), and 14 independent Layer C modules (75–210 min per service). A+B is 15 contact hours; a worker’s design path adds only the exact C service(s) requested. These durations, 80% knowledge and 80/100 practical thresholds, question-bank proposals, critical checkpoints, assessor standards and experience-evidence methods remain drafts—not approvals.

The reviewed source contains 14 matching service rows with `qualExpected = EXPERIENCE`, but that field is not proof of experience or a legal credential. All 14 remain design candidates. The current app uses local study-note ticks, while the backend refuses `APPROVE` until trusted course/attendance evidence is configured. Activation is a separate global administrator action that checks approved KYC and global `worker_training.status == COMPLETED`; the inspected quote path has no exact-service training-result check. Guarantor review exists separately and mirrors a guarantor status onto an existing KYC row, but the reviewed activation/training prerequisites do not directly query it. The application must remain fail-closed; do not infer competence across the catalogue.

**Recommended immediate action:** authorize professional reviews and owner decisions—not a live cohort or code change. Resolve policy, legal, technical/safety, evidence, experience, translation and privacy gates first. Then prepare a separately authorized, testable evidence-contract/fail-closed design. Keep every service in the design pool until its own approval is considered; no automatic March 2027 go-live.

## Candidate services retained — design only, no activation

Exact IDs/names below match `ServiceTaxonomy.kt`; all source rows are `EXPERIENCE` and currently `primaryEligible = true` / `additionalEligible = true`. Those fields are catalogue metadata, not a qualification, pass, licence or permission to quote. The complete exact categories, families, durations and per-service evidence questions are in the decision register.

| ID | Exact service name | Draft C minutes | Current A2-F disposition |
|---|---|---:|---|
| `srv_036` | Deep Home & Move-In Cleaning | 120 | Design candidate; separate future decision |
| `srv_037` | Routine Domestic House Cleaning | 90 | Design candidate; separate future decision |
| `srv_044` | Hand Washing & Line Drying | 75 | Design candidate; separate future decision |
| `srv_045` | Ironing & Wardrobe Organization | 90 | Design candidate; separate future decision |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | 90 | Design candidate; separate future decision |
| `srv_050` | Garden Bed Planting & Weed Control | 120 | Design candidate; separate future decision |
| `srv_051` | Compound Leaf Raking & Sweeping | 75 | Design candidate; separate future decision |
| `srv_102` | Mobile Car Foam Wash & Vacuum | 120 | Design candidate; separate future decision |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | 150 | Design candidate; separate future decision |
| `srv_106` | Men's Doorstep Haircut & Beard Trim | 150 | Design candidate; separate future decision |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | 180 | Design candidate; separate future decision |
| `srv_109` | Bridal & Event Makeup Application | 150 | Design candidate; separate future decision |
| `srv_122` | Event Photography & Portrait Shoots | 180 | Design candidate; separate future decision |
| `srv_123` | Event Videography & Highlight Reel | 210 | Design candidate; separate future decision |

## Concise 15-decision table

Every recommendation below is **proposed, not approved**. IDs and full rationale/options/risks/review work/cohort and activation impacts are in `SKILLS_EXCHANGE_A2F_OWNER_DECISION_REGISTER.md`.

| ID | Decision | Class | Recommendation for owner review |
|---|---|---|---|
| D01 | Curriculum scope, objectives, exclusions and versioning | Joint gate | Preserve A/B/C design and 14 services; issue a dated version only after exact-scope, safety and legal review; reconcile “2–3 Day” UI copy separately. |
| D02 | Versioned question bank and answer keys | Joint gate | Do not score the 78 teaching seeds as a production bank. Build a blueprint for all 32 modules, risk-based critical coverage, parallel forms and reviewed accessible answers. |
| D03 | Knowledge/practical thresholds | Joint gate | Treat ≥80% per module and ≥80/100 practical as hypotheses only; validate cut scores and scoring rules before any real result. Critical failures remain non-compensable. |
| D04 | The 122 critical checkpoint definitions | Joint gate | Review the A2-E set row-by-row against source conditions, including the 47 additional atomic entries not independently reconciled one-by-one; obtain exact-service and safety sign-off. |
| D05 | `PASS` / `FAIL` / `NOT_OBSERVED` | Joint gate | `PASS` only on direct evidence; `FAIL` only after a valid opportunity; `NOT_OBSERVED` blocks pass and triggers a new valid attempt, not a learner-fault finding. Resolve the draft contradiction. |
| D06 | Separate `EXPERIENCE` evidence per service | Joint gate | Define a distinct evidence method/result for each exact service; allow proportionate alternatives; do not treat the training practical or catalogue label as prior experience. |
| D07 | General instructor qualifications | Joint gate | Set a train-the-trainer/authorization standard for A/B and specialist boundaries; use qualified experts where subject matter exceeds the trainer’s competence. |
| D08 | Exact-service C assessor qualifications | Joint gate | Require documented competence in each exact service; family similarity is insufficient; use independent review and calibrated assessors for disputed/critical results. |
| D09 | Retakes, remediation and appeals | Owner choice with review | Keep initial + two reassessments as a draft planning default only; targeted remediation, preserved attempts, independent procedural appeal, no unapproved retake fee. |
| D10 | Languages, translation and interpretation | Joint gate | Owner selects priority languages; competent translation/interpreter and independent bilingual review must establish equivalence; defer if support is unavailable. |
| D11 | Ugandan legal/regulatory review | Professional review + owner disposition | Obtain written, exact-service advice from qualified Ugandan counsel/appropriate authorities. Unknown stays hold; missing platform licence key is not exemption. |
| D12 | Technical/operational/safety review | Joint gate | Validate each scope, method, equipment/PPE, safe station and actual operational routes; no live hazardous demonstrations or invented emergency/waste contacts. |
| D13 | Attendance and trusted evidence | Joint gate | Design an identity-bound, versioned, auditable source. Keep backend fail-closed until evidence is designed, implemented and tested; local ticks/screenshots are not proof. |
| D14 | Privacy, access, retention and correction | Joint gate | Approve purpose, minimization, least privilege, audit, worker correction, retention/deletion and media handling before collecting records. |
| D15 | KYC, guarantors, training, `EXPERIENCE`, service eligibility and activation | Joint gate | Keep decisions distinct; confirm guarantor linkage; require future exact-service fail-closed eligibility; global completion is not competency across 14 services. |

### Owner decisions versus professional decisions

- **Owner choices:** approve the internal learning objectives/business scope; select supported-language priorities and budget; set the approved experience-evidence policy; select retake/appeal policy; decide cohort size and funding; make a separate, evidence-based go/no-go for each service. These are not legal or technical findings.
- **Professional review:** Ugandan legal/authority applicability; exact-service technical competence; safety and emergency methods; chemical/product/sanitation practice; wastewater, environmental and waste routes; electrical/vehicle boundaries; safeguarding; privacy/data handling; assessment standard-setting; translation equivalence.
- **Joint decisions:** curriculum, item bank, thresholds, checkpoints, instructor/assessor authorization, language rollout, attendance/evidence source, `EXPERIENCE` procedure, privacy design and the relationship between global activation and per-service eligibility. Owner acceptance does not replace required professional review.

## Recommendations and gates

### Decisions to request now (without authorizing delivery)

1. Confirm that the 8 A / 10 B / 14 separate C architecture and durations are the proposed baseline for review, not final approval.
2. Confirm the 14 services remain in the design pool and that no service is being selected for March 2027 by this decision.
3. Assign accountable owners for D01–D15 and commission Ugandan legal, safety, exact-service technical, privacy, safeguarding, sanitation, wastewater/environmental, electrical/chemical, assessment and language review as applicable.
4. Authorize row-by-row reconciliation of all 122 proposed checkpoints and a question-bank blueprint; do not yet score learners.
5. Ask the training owner to propose one evidence method per exact `EXPERIENCE` service, with equivalent routes and data minimization.
6. Confirm the guarantor-to-KYC policy dependency; do not infer it from the current global activation precondition.
7. Set a planning budget envelope and choose whether future training is English-led, interpreted per session, or supported by reviewed translated materials. These choices do not waive comprehension or safety review.
8. Approve the *next engineering work item only after policy decisions*: a separately reviewed evidence contract and fail-closed acceptance-test design. No application behaviour changes are part of A2-F.

### Independent gates (must not be collapsed)

| Gate | Required before proceeding | Failure/missing evidence outcome |
|---|---|---|
| Curriculum approval | Owner-approved, versioned objectives/scopes after applicable professional review | No live delivery of that version |
| Cohort delivery | Qualified instructors/assessors, approved language, venue, equipment, operational support and safe practice | Do not start the cohort/station |
| Trusted attendance | Identity-bound course/session/version/time/participation evidence, designed, implemented and tested | No completion claim; hold/repeat validly |
| Assessment records | Approved items/rubrics/checkpoints, valid attempt, assessor authorization, explicit critical results and audit trail | No summative result; missing/invalid evidence is hold |
| Internal completion | A/B plus only the exact requested C passes and independent authorized evidence review | No internal completion outcome |
| `EXPERIENCE` approval | Separate, approved evidence method and reviewer for the worker–service pair | Hold the exact service if required evidence is unresolved |
| Service-specific eligibility | Exact ID plus every applicable training, `EXPERIENCE`, legal/credential, safety/operational and privacy gate | No offer/quote for that exact service |
| Worker activation | Separate authorized admin decision after current KYC, guarantor dependency as decided and platform prerequisites | No account activation; activation still does not clear all 14 services |

**Fail-closed statement:** current backend training approval must remain fail-closed until trusted evidence is designed, implemented and tested. Do not create records or bypasses. A global `worker_training.status == COMPLETED` is not a per-service competency record.

## Time and UGX budget scenarios — estimates, not quotations

Figures below are **internal planning estimates, not supplier quotes, market-rate findings, approved fees or permission to deliver**. Rates are unverified modelling assumptions. Estimates exclude one-time legal/technical/safety/curriculum approval work and assume a safe venue, approved materials and qualified people are available. Add 10% contingency to lean estimates and 15% to comprehensive estimates.

### Time assumptions

- A+B = 900 min / **15 contact hours**; one C adds 75–210 min / **1.25–3.5 contact hours**. Example C uses 150 min, making A+B+C **17.5 contact hours**.
- Additional observed practical planning allowance (not approved): A/B **3h per learner** (18 modules × ~10 min each); exact-service C **1.5–3h per learner** (2h in the 150-min example). Add breaks, travel, formal bank time and any retakes separately.
- One person: A+B ≈ **18 contact + practical hours**; typical A+B+C ≈ **22.5 hours**, before breaks/travel and admin.
- Six-person small-group example: all learners take the **same** C service; group teaching is shared, but each practical is individual. One station takes about **30 assessor-hours** for six (18 A/B + 12 C) and one administrator is budgeted to coordinate records, not to replace qualified instructors/assessors. Plan one group at a time; mixed C services add separate qualified capacity.

### Component breakdown (UGX thousands)

| Scenario/cost line | Lean A+B individual | Comprehensive A+B individual | Lean A+B + one C individual¹ | Comprehensive A+B + one C¹ | Lean group of 6, same C¹ | Comprehensive group of 6, same C¹ |
|---|---:|---:|---:|---:|---:|---:|
| Trainers, assessors and administrator | 1,265 | 3,990 | 1,750 | 5,220 | 4,120 | 11,870 |
| Equipment / consumables / materials | 150 | 450 | 400 | 1,050 | 1,450 | 3,750 |
| Venue | 360 | 1,140 | 450 | 1,470 | 950 | 3,570 |
| Local transport | 150 | 400 | 210 | 550 | 350 | 1,200 |
| Interpretation during delivery/assessment | 0² | 1,425 | 0² | 1,838 | 0² | 4,463 |
| Bilingual material QA allocation | 0 | 500 | 0 | 750 | 0 | 1,000 |
| Subtotal | 1,925 | 7,905 | 2,810 | 10,878 | 6,870 | 25,853 |
| Contingency | 193 (10%) | 1,186 (15%) | 281 (10%) | 1,632 (15%) | 687 (10%) | 3,878 (15%) |
| **Estimated total** | **2,118** | **9,091** | **3,091** | **12,509** | **7,557** | **29,730** |
| **Estimated per learner** | **2,118** | **9,091** | **3,091** | **12,509** | **1,260** | **4,955** |

¹ One C is the 150-minute example. Exact C service equipment and assessment time can change the cost. The C practical assessor is separate from the instructor in the comprehensive column. ² Lean figures assume participants can demonstrate comprehension in an approved language. If they need an interpreter, do not proceed without one: add approximately UGX **990,000** for A+B individual, **UGX 1,238,000** for A+B+C individual, or **UGX 2,613,000** for a six-person group, including the corresponding contingency. This yields roughly UGX 3.11m, 4.33m and 10.17m total respectively.

**What the staffing/material lines assume:** lean A+B trainer UGX 60k/h, A/B assessor UGX 75k/h, C specialist instructor/assessor UGX 100k/h, administrator UGX 35k/h; comprehensive A/B trainer UGX 120k/h, safety co-facilitator UGX 150k/h, C specialist instructor/assessor UGX 200k/h, administrator UGX 65k/h. Venue assumptions are UGX 20k/h lean and 60k/h comprehensive. Interpreter assumptions are UGX 50k/h and 75k/h. Travel and equipment are cohort/individual allowances; camera/video, hair/grooming, vehicle, chemical and runoff/water controls may require a materially higher verified budget. Use actual approved payroll and supplier quotes before commitment.

**Translation setup outside the scenario totals:** a rough, unquoted planning envelope is **UGX 8–25m per target language** for professional translation and independent review of the current A/B/C draft library. The item bank is not yet authored and will add work. Recount final material and request real quotes; this range does not mean Luganda or Swahili content is available or approved. Comprehensive scenario totals include only per-cohort interpreter and QA allocations, not full-library translation.

## Blockers before any live cohort or service activation

1. No owner-approved curriculum/version, validated threshold, production question bank or approved 122-checkpoint set.
2. No row-by-row independent reconciliation of the 47 additional checkpoint obligations; `NOT_OBSERVED` conflict remains unresolved in the assessment draft.
3. No authorized instructor/assessor roster, exact-service competence verification or calibration study.
4. No approved `EXPERIENCE` evidence method for any of the 14 services; no service-specific legal/credential determination.
5. No written Ugandan legal/authority review. Absence from the app’s five-family licence map is not legal clearance.
6. No professional sign-off or confirmed operational route for service-specific chemicals, sanitation, electrical faults, wastewater/runoff, hazardous waste, safeguarding, venue/media consent or incident escalation.
7. No approved translation or interpretation protocol, privacy/access/retention policy, trusted attendance store or assessment record store.
8. No future exact-service eligibility enforcement/test. Current activation remains global; current quote path does not check per-service competency. No code change is authorized in A2-F.
9. Guarantor/KYC relationship requires owner confirmation: guarantor status is stored separately/mirrored, while inspected activation and training approval prerequisites check KYC/global training, not guarantor status directly.

## Owner approval questions

1. Do you approve A1–A8, B1–B10 and the 14 separate C modules as the **baseline for further review**, without approving delivery or activation?
2. Do you reaffirm that all 14 exact IDs remain in the design pool and that March 2027 remains a separate, per-service go/no-go rather than an automatic launch date?
3. Who is accountable for each of the 15 decisions, and who will commission qualified Ugandan legal and local-authority review?
4. Will the 80% knowledge / 80/100 practical proposal be sent for standard-setting, rather than used as-is? Who is the assessment specialist?
5. May the owner assign exact-service technical and safety reviewers to reconcile the 122 checkpoints row-by-row, including the 47 additional obligations?
6. What distinct evidence and acceptable alternatives should satisfy `EXPERIENCE` for each service, and who may review it without retaining unnecessary customer data?
7. What general instructor and exact-service assessor competence evidence is acceptable? Is independent review required for every final result or only defined cases?
8. Should the proposed initial attempt + two reassessments be the default after fairness review? Will any retake fee be prohibited unless separately approved?
9. Which languages should be supported first, and should the next budget use full interpretation, professionally reviewed translations, or both?
10. Does approved KYC necessarily depend on approved guarantors in the current intended policy? If yes, where is that dependency authoritatively enforced and tested?
11. What data purpose, access roles, retention/deletion period and worker correction/appeal mechanism should be sent to privacy/legal review?
12. What budget ceiling and funding responsibility should be assumed for a one-person path and a six-person same-service cohort? Are the stated estimates adequate as an initial planning envelope?
13. After owner/professional decisions, may engineering prepare the evidence-contract and fail-closed test design as a separate milestone, with no production behavior change until separately approved?

## Next engineering task (future, separate authorization)

Prepare a reviewed **evidence-contract and fail-closed acceptance-test design** linking an authenticated worker UID to approved programme/module versions, trusted attendance, item-level and critical checkpoint results, practical attempts, assessor competence, independent review, separate `EXPERIENCE`/external-credential dispositions and one exact service ID. Specify append-only corrections and `NOT_OBSERVED`/hold semantics. Tests must prove: client writes cannot grant completion; missing/stale/unconfirmed evidence fails closed; no cross-service inheritance occurs; and a global completion marker cannot clear service-specific eligibility. Implement only after owner authorization, privacy/security review and professional decisions. Until then, keep backend training approval fail-closed.

## Source basis and A2-F deliverables

Required current-source reads: `SKILLS_EXCHANGE_WORKER_TRAINING_PROGRAMME_DRAFT.md`, `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md`, `SKILLS_EXCHANGE_TRAINING_CRITICAL_CHECKPOINT_REGISTER_DRAFT.md`, `SKILLS_EXCHANGE_TRAINING_CATEGORY_AUDIT.md`, `SKILLS_EXCHANGE_A2D_REVIEW_AND_ALIGNMENT_REPORT.md`, `SKILLS_EXCHANGE_A2E_INDEPENDENT_REVIEW_PACKAGE.md`, and `docs/DOCUMENT_MAP.md`.

Behaviour was checked read-only against `ServiceTaxonomy.kt`, `AccountComplianceDialog.kt`, `SkillsExchangeViewModel.kt`, `functions/src/index.ts`, `functions/src/quoteWorkflow.ts`, `functions/src/tradeLicensing.ts`, and `firestore.rules`. No source, rules, catalogue, PRD, training record, worker state or activation state is changed by A2-F.

- `SKILLS_EXCHANGE_A2F_OWNER_DECISION_REGISTER.md` — 15 detailed decisions, current-source facts, alternatives, risks, recommendation, owner/professional boundaries, cohort/service impacts, gates and cost model.
- `SKILLS_EXCHANGE_A2F_OWNER_REVIEW_PACKAGE.md` — this executive review package with concise decisions, owner questions, professional reviews, blockers, gates, scenarios and next engineering task.
- `docs/DOCUMENT_MAP.md` — map entries added for both A2-F documents; existing entries retained.

**A2-F outcome requested:** review and decide; do not treat these materials as approval. Professional review, curriculum approval, trusted evidence design/implementation/testing, cohort delivery, service-specific eligibility and worker activation remain future work.
