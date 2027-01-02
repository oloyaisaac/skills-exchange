# Skills Exchange A2-F — Owner Decision Register

- **Prepared:** 2026-11-24
- **Status:** decision-preparation material for accountable owner and professional review — **not an approval, implemented policy, qualification, legal opinion, or authority to deliver training or activate a service**.
- **Scope:** documentary review only. No application/security behaviour, catalogue data, worker state, evidence record, pilot permission or activation state is changed here.

> **Decision boundary:** preserve the explicit business-owner-approved distinction that **all 14 services below remain in the training design pool**, while any pilot or production activation is a separate decision for each exact service. The design-pool decision is not permission to deliver a cohort, accept work, quote, or activate. No service is automatically approved for March 2027. Training or assessment for one service never transfers to another.

## 1. How to use this register

Each D01–D15 entry records the decision requested, rationale, current documented position, options and trade-offs, risk, recommendation, whether the owner can decide alone, required professional review, pre-implementation work, cohort impact, and service-activation impact. All recommendations are **proposals for a decision**, not adopted positions. “Owner” means the accountable business/product owner; “professional” means a suitably competent reviewer or authority for the relevant subject.

Decision classes:

- **OWNER CHOICE:** business priorities or internal policy the owner may set, while respecting applicable law and professional findings.
- **PROFESSIONAL REVIEW:** a question whose correctness cannot be established by business preference alone (for example, legal status or a technical safety method).
- **JOINT GATE:** the owner chooses policy and accepts accountability only after relevant professional review; both are required before use.

The documents describe draft scope and recommendations. They do not establish that an instructor, reviewer, permit, approved product, emergency contact, wastewater route, assessor, evidence store or translation exists.

## 2. Verified design pool and current-source facts

### Exact catalogue rows retained in the design pool

The following IDs, exact names, categories, families and `EXPERIENCE` values are read directly from `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` (rows around lines 77–201). Each currently has `primaryEligible = true` and `additionalEligible = true`; these are catalogue flags, not competence or launch approval. Preserve spelling, IDs, category/family and metadata; do not edit `ServiceTaxonomy.kt` or catalogue metadata as part of A2-F.

| ID | Exact catalogue service name | Category → skill family | `qualExpected` | Draft C contact time |
|---|---|---|---|---:|
| `srv_036` | Deep Home & Move-In Cleaning | Cleaning → Housekeeping | EXPERIENCE | 120 min |
| `srv_037` | Routine Domestic House Cleaning | Cleaning → Housekeeping | EXPERIENCE | 90 min |
| `srv_044` | Hand Washing & Line Drying | Cleaning → Laundry | EXPERIENCE | 75 min |
| `srv_045` | Ironing & Wardrobe Organization | Cleaning → Laundry | EXPERIENCE | 90 min |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | Cleaning → Laundry | EXPERIENCE | 90 min |
| `srv_050` | Garden Bed Planting & Weed Control | Cleaning → Gardening | EXPERIENCE | 120 min |
| `srv_051` | Compound Leaf Raking & Sweeping | Cleaning → Gardening | EXPERIENCE | 75 min |
| `srv_102` | Mobile Car Foam Wash & Vacuum | Automotive → AutoDetailing | EXPERIENCE | 120 min |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | Automotive → AutoDetailing | EXPERIENCE | 150 min |
| `srv_106` | Men's Doorstep Haircut & Beard Trim | Personal → BeautyGrooming | EXPERIENCE | 150 min |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | Personal → BeautyGrooming | EXPERIENCE | 180 min |
| `srv_109` | Bridal & Event Makeup Application | Personal → BeautyGrooming | EXPERIENCE | 150 min |
| `srv_122` | Event Photography & Portrait Shoots | Personal → CateringEvents | EXPERIENCE | 180 min |
| `srv_123` | Event Videography & Highlight Reel | Personal → CateringEvents | EXPERIENCE | 210 min |
| **Total** | **14 distinct service designs** |  |  | **1,800 min across all 14; not per worker** |

A worker’s draft path is Layer A + Layer B + only the requested exact Layer C service(s). The 1,800-minute C sum is the combined design-library time; it is not a requirement that every worker take all 14. No C result, prior-experience finding, credential or eligibility decision transfers across IDs.

### Source behaviour inspected for this review

- The Android `WorkerTrainingScreen` currently shows three **local study-note** modules (`platform_rules` 45 min, `escrow_guidelines` 30 min, `customer_etiquette` 25 min; 100 min total) and “2–3 Day Rule Training” copy. Those ticks are not trusted attendance, assessment or completion evidence (`AccountComplianceDialog.kt`, `SkillsExchangeViewModel.kt`).
- `getMyWorkerTrainingState` reads a global `worker_training` status. The authenticated worker can request review with no scores/module claims. `reviewWorkerTraining` rejects `APPROVE` until trusted course/attendance evidence is configured; it only permits `CHANGES_REQUIRED` (`functions/src/index.ts`, approximately lines 6463–6615). Firestore rules deny client create/update/delete on `worker_training` (`firestore.rules`, approximately lines 707–716).
- The admin activation transaction checks `worker_kyc.status == APPROVED` and global `worker_training.status == COMPLETED`; it does not query a per-service assessment record (`functions/src/index.ts`, approximately lines 7014–7025). The quote eligibility path checks activation/KYC and, for the current platform family-key list, an approved matching licence record; it contains no exact-service training-result check (`functions/src/quoteWorkflow.ts`, `functions/src/tradeLicensing.ts`).
- Current platform licence keys are `Electrical`, `Plumbing`, `Fumigation`, `AutoElectrical` and `Fitness`. None of the 14 design-pool families appears in that list. The code explicitly says its list is not legally complete and that a typed licence reference is not issuer verification. Absence from that platform list is **not** a legal exemption or a finding that no qualification/permit applies.
- Guarantors have a separate submission and review flow. The guarantor review writes a `guarantorStatus` mirror onto an existing `worker_kyc` record, but the inspected training-review and activation prerequisites do not directly query the guarantor submission/status. Owners must resolve that linkage; this register does not infer that approved KYC necessarily means guarantors are approved.

### Draft counts and durations (not validated or approved)

- Layer A: 8 modules, **420 minutes (7 hours)**.
- Layer B: 10 modules, **480 minutes (8 hours)**.
- A+B: **900 minutes (15 hours)**.
- Layer C: 14 distinct modules, **75–210 minutes per applicable service**; 1,800 minutes across the library.
- Assessment source: 32 modules; 78 printed question prompts (16 A, 20 B, 42 C), of which 75 are marked critical. These are teaching seeds, not the production question bank.
- A2-E’s checkpoint draft states **122 unique checkpoint IDs**: 15 A, 31 B, 76 C; it says 75 marked-critical prompt rules are mapped and lists 47 additional atomic obligations. That is a draft count/claim, not safety validation. The 47 additions have not been independently reconciled one-by-one to every source condition in this A2-F review.

## 3. The 15 decisions

### D01 — Curriculum scope, objectives, exclusions and versioning **[JOINT GATE]**

- **Decision:** approve or revise the A1–A8, B1–B10 and 14 separate C objectives, scopes/exclusions, proposed contact times, delivery rules, change control and versioning before any live delivery.
- **Rationale:** the content touches chemicals, electrical-adjacent work, sanitation, wastewater, safeguarding, privacy, customer property and task-specific competence. A written draft cannot make those procedures safe or legally correct. The current app has no approved programme-version record.
- **Documented position:** the programme draft is `SE-WTP-A2D-DRAFT-0.1`, unapproved; A=420 min, B=480 min, C=75–210 min per service. It retains 14 candidates. The UI’s 100 local study-note minutes and “2–3 Day” wording do not match or evidence this proposed course schedule. The earlier six-module version remains unresolved in the A2-D report and must not be silently reconstructed or merged.
- **Options:** (a) approve the current draft as a baseline after service/legal/safety review — fastest, but only if corrections and a version record are complete; (b) publish a revised v1 with changed content/durations — clearer authority, but takes more review and rework; (c) defer live curriculum approval while retaining the complete design pool — safest while reviewers or operational routes are missing, but delays a cohort. None removes a service from the design pool.
- **Risks:** uncontrolled version drift; teaching an unsafe or inaccurate boundary; mixing local notes with the proposed programme; workers assessed on a different version than the one recorded; a calendar-day claim unsupported by contact-time plans.
- **Recommendation (not approved):** preserve the structure and 14-service design pool; issue a new, dated and immutable programme version only after owner approval and competent review of exact task boundaries. State contact minutes separately from breaks, travel and additional assessment. Reconcile UI copy and evidence model in a later authorized change.
- **Can owner decide alone?** **Partly.** Owner sets business objectives, scope priorities and version policy; exact technical, safety, legal, sanitation and safeguarding content needs competent review.
- **Required professional review:** training designer/assessment specialist; exact-service technical reviewers; safety lead; Ugandan legal adviser/appropriate authorities for relevant scopes; privacy/safeguarding/sanitation/environment specialists as triggered by the service.
- **Pre-implementation work:** learning-objective map; per-service scope/exclusion review; change-control and version identifier; instructor guide; approved translation plan; reconcile “2–3 Day” copy; decide whether the old six-module source can be located and compared.
- **Cohort impact:** no cohort until the exact version, lesson material, trainers, venues and safe delivery conditions are approved. A revised version may require instructor retraining and learner re-assessment.
- **Service-activation impact:** curriculum approval alone grants no pass, `EXPERIENCE` finding, service eligibility or activation. Every exact service remains separately held until its later gates pass.

### D02 — Versioned question bank and answer keys **[JOINT GATE]**

- **Decision:** approve the bank blueprint, item count, risk-based critical coverage, acceptable answers, scoring, parallel forms, language versions, security and update process.
- **Rationale:** 78 printed prompts are insufficient to operate 32 module assessments, protect answer quality or reliably sample safety-critical objectives. A question bank is not a practical checkpoint register.
- **Documented position:** current 78 prompts/75 critical flags are draft teaching seeds. The assessment standard proposes at least 10 scorable items per module (320 if applied to all 32) and at least three critical items where module risk warrants it; neither a complete bank nor validated keys exist. Risk-based critical counts are not automatically three for every module.
- **Options:** (a) score the printed prompts — quick, but too small and confounds teaching/retesting; (b) build a versioned blueprint with objective-tagged items, parallel forms and risk-based critical coverage — more effort, better coverage and fairness; (c) defer scored assessments until this work is completed — safest, with no scored cohort meanwhile.
- **Risks:** predictable answers, missed hazards, cultural/language ambiguity, coaching, inconsistent assessors, unfair retakes, or claiming a 78-prompt seed set is a complete bank.
- **Recommendation (not approved):** do not use the printed seeds as a production test. Draft and review an item blueprint for every A/B/C module, with answer rationale, acceptable plain-language responses, critical flag, version, source and language equivalence. Select and validate the minimum bank size; keep C items exact-service-specific.
- **Can owner decide alone?** **No.** Owner chooses the policy/budget; assessment measurement, safety and service experts must validate coverage and answer keys.
- **Required professional review:** assessment/measurement specialist; exact-service technical and safety reviewers for C and B critical items; competent bilingual reviewers for translated items; privacy/security review if response evidence is retained.
- **Pre-implementation work:** map each item to objectives/checkpoints; author blueprint and secure parallel forms; test reading level and acceptable responses; define oral/demo equivalent; validate item difficulty and critical coverage; create version/change rules.
- **Cohort impact:** no scored cohort until every required module has an approved form/key and an accessible equivalent. Training may not use a draft score to imply competency.
- **Service-activation impact:** a passing general or family-level item set cannot clear an exact C service; a bank result only supports the exact approved module/version and only after all other gates.

### D03 — Knowledge and practical pass thresholds **[JOINT GATE]**

- **Decision:** adopt, revise or replace the provisional ≥80% knowledge score per module and ≥80/100 practical score per applicable module, including rounding and non-compensable critical gates.
- **Rationale:** these cut scores have not been validated; false passes and false failures both affect worker livelihoods and safety.
- **Documented position:** the assessment standard proposes ≥80% separately for each module, ≥80/100 for applicable practical rubrics, unrounded calculation, and every critical item/checkpoint passed. No cross-module or cross-service averaging is allowed. The figures are recommendations only.
- **Options:** (a) keep 80/80 as a provisional standard — simple, but unvalidated; (b) conduct criterion-referenced standard setting and adjust by evidence — more defensible, but requires assessment expertise and trial time; (c) use a different evidence-based threshold/rubric — flexible, with more validation burden. A critical safety failure must not be compensated by any total score under any option.
- **Risks:** arbitrary thresholds; scores that do not predict safe performance; inconsistent partial credit; rounding creating a pass; treating a rubric total as a substitute for a binary critical gate.
- **Recommendation (not approved):** retain 80/80 only as a hypothesis for validation. Set a per-module cut using an assessment specialist and safety/service reviewers, publish rounding and partial-credit rules, and pilot/calibrate before real decisions. Do not relax a critical stop rule to improve completion rates.
- **Can owner decide alone?** **No.** The owner approves policy after assessment, safety and service-level review; cannot validate a cut score by preference alone.
- **Required professional review:** psychometric/assessment specialist, safety lead and exact-service technical assessors; accessibility review for equivalent modes.
- **Pre-implementation work:** item blueprint; rubric scales; standard-setting method; assessor calibration; pilot analysis; appeals/invalid-attempt rules; published score calculation and rounding.
- **Cohort impact:** until validated/approved, no official scores, passes or failures. Any validation cohort must be explicitly non-activating and appropriately consented/authorized.
- **Service-activation impact:** a numerical score never authorizes a service alone; exact service criticals, practical evidence, `EXPERIENCE`, legal/credential and eligibility decisions remain distinct.

### D04 — Approval and traceability of the 122 critical checkpoints **[JOINT GATE]**

- **Decision:** approve, correct or replace the 122 proposed checkpoint definitions, source mappings, observable behaviors, inert stations, assessor classes and required evidence.
- **Rationale:** safety controls need a valid opportunity, observable behavior, safe simulation and traceable result; the count itself does not prove coverage or sufficiency.
- **Documented position:** A2-E lists A1–A8: 15; B1–B10: 31; C1–C14: 76; total 122. It reports 75 marked-critical question seeds and 47 additional atomic obligations. It asserts coverage, but the additional 47 were not independently reconciled one-by-one to all source conditions in this review. No checkpoint is approved or validated.
- **Options:** (a) accept the register as written — least work but leaves mapping/technical sufficiency unverified; (b) reconcile every ID to the exact source sentence, hazard/control, valid station and assessor before approval — slower but auditable; (c) re-author the register from a source inventory — cleanest if material gaps are found, but higher effort. Keep historical IDs/version links if rows change.
- **Risks:** omitted/duplicated condition; broad rubric hiding a critical behavior; unsafe prop or live hazard; assessor unable to observe; broad family credit; invalidly treating a setup failure as learner failure.
- **Recommendation (not approved):** use the A2-E register as a review candidate only. Conduct a row-by-row source reconciliation for all 122, including the 47 additional obligations; obtain independent B safety review and exact-service C review; test every station using inert props only. Do not claim “zero unmapped” as independently verified until that reconciliation is recorded.
- **Can owner decide alone?** **No.** Owner owns the decision record; safety and exact-service reviewers must validate the checkpoint substance, simulation and stop conditions.
- **Required professional review:** safety lead; relevant technical expert per C module; sanitation/chemical/electrical/vehicle/privacy/safeguarding/environment/wastewater professionals where applicable; assessment specialist; instructor/assessor calibration.
- **Pre-implementation work:** trace each checkpoint to source rule and objective; approve safe station/props; map A/B module stations to rubrics; independently check ID uniqueness and missing conditions; version the register; train assessors.
- **Cohort impact:** no scored practicals until the applicable checkpoint set and station are approved and accessible. A failed station/setup must be distinguished from a valid worker failure.
- **Service-activation impact:** only the exact C service with its own approved checkpoint results can proceed to the next gate; no assessment result transfers across services or clears March 2027 inclusion.

### D05 — Meaning of `PASS`, `FAIL` and `NOT_OBSERVED` **[JOINT GATE]**

- **Decision:** approve one consistent result vocabulary, especially how an unobserved critical item/checkpoint affects a learner versus a failed station.
- **Rationale:** current drafts contain an unresolved fairness/safety ambiguity. Missing evidence must never become a pass, but a broken station is not evidence of unsafe learner behavior.
- **Documented position:** the assessment standard §2 calls a wrong, omitted or unobserved critical response a critical failure; §6.4 says a failed assessor/tool/venue/version or recording setup is `INCOMPLETE_OR_HOLD`, not a worker failure. A2-E proposes `NOT_OBSERVED` blocks pass and requires a new attempt, but is not deployed policy.
- **Options:** (a) treat every unobserved item as learner `FAIL` — conservative against false pass, but unfair when no valid opportunity existed; (b) `NOT_OBSERVED` = no pass/hold/new valid attempt; `FAIL` only after a valid opportunity and unsafe/incorrect response — fair and auditable, but needs robust attempt records; (c) allow an assessor to infer performance from other evidence — flexible but risks undocumented inference and unsafe pass.
- **Risks:** false pass from missing evidence; false failure after equipment/assessor failure; overwritten attempts; an appeal erasing a valid unsafe observation.
- **Recommendation (not approved):** adopt option (b) for review: `PASS` only when directly observed and all criteria met; `FAIL` only for an incorrect/unsafe action on a valid opportunity; `NOT_OBSERVED` blocks module pass and prompts a new valid attempt, without calling the learner unsafe. A valid omitted response can be a failed response when the item was presented clearly and an answer was required. Preserve original evidence and independent procedural appeal.
- **Can owner decide alone?** **No.** This is a joint assessment, safety and worker-fairness rule.
- **Required professional review:** assessment specialist, safety lead, legal/worker-fairness reviewer, privacy/records custodian; accessibility reviewer for language or disability-related non-observation.
- **Pre-implementation work:** align §§2 and 6.4; specify state transitions, evidence, invalidation and attempt preservation; test interrupted station and unavailable interpreter scenarios; approve appeal route.
- **Cohort impact:** no summative decisions until the rule is approved, disclosed and configured; invalid station means reschedule/hold, not a worker failure.
- **Service-activation impact:** `NOT_OBSERVED`, missing, contradictory or invalid evidence blocks the affected exact module/service; it never grants eligibility or global completion.

### D06 — Separate `EXPERIENCE` evidence for each service **[JOINT GATE]**

- **Decision:** define whether and how the source `qualExpected = EXPERIENCE` signal is satisfied for each worker–service pair, including acceptable alternatives, verification, recency, reviewer and hold state.
- **Rationale:** catalogue metadata is not proof. A training demonstration proves only observed performance in that test; it does not establish past work experience.
- **Documented position:** every retained service has source `qualExpected = EXPERIENCE`. The current source does not define an experience record/verification method. The drafts suggest references/work samples as possibilities, not approved rules. The platform family licence list does not answer experience or legal requirements.
- **Options:** (a) self-attestation — lowest burden, weak verification and potential misrepresentation; (b) one or more consented references/work samples — more relevant evidence, but cost/privacy/access risks; (c) structured work history with proportionate evidence and alternative demonstrations — flexible, but requires reviewer training and clear vocabulary; (d) decide a service-specific exception or equivalent pathway only after owner/professional review — avoids false uniformity but requires documented rationale. No option should convert an internal course score into historical experience.
- **Risks:** excluding competent workers without conventional records; accepting unverifiable claims; collecting unnecessary customer media/identity data; conflating course demonstration with prior experience; transferring evidence across services.
- **Recommendation (not approved):** make a separate, service-specific policy and result for each of the 14 exact IDs. Prefer minimized, consented, relevant and alternative evidence routes; distinguish self-reported, reviewed and externally verified evidence. Keep uncertain/unavailable evidence as `UNCONFIRMED`/hold until the owner has adopted a defensible rule.
- **Can owner decide alone?** **Partly.** The business owner sets the required level and allowed evidence; privacy/legal review and service competence input are needed for collection/verification and equivalence.
- **Required professional review:** exact-service competency reviewer; privacy/data-protection owner and legal adviser for references, media and retention; credential reviewer if the evidence is a credential.
- **Pre-implementation work:** write 14 service-specific evidence definitions; define equivalent paths, recency, acceptable sources, reviewer role, consent, minimization, false/unclear evidence handling and appeal; do not create example records.
- **Cohort impact:** no worker is deemed to have met `EXPERIENCE` because they attend, pass a quiz, demonstrate a training station or hold a service in their profile.
- **Service-activation impact:** unresolved required experience evidence holds that exact service only; it does not remove the service from the design pool, imply legal exemption, or allow another service’s evidence to substitute.

**Service-specific experience questions to resolve (examples only; none is a required evidence type yet):**

| ID | Exact service | Service-specific question for the future evidence policy |
|---|---|---|
| `srv_036` | Deep Home & Move-In Cleaning | What evidence distinguishes comparable deep/move-in cleaning experience from routine cleaning? |
| `srv_037` | Routine Domestic House Cleaning | What evidence is proportionate for recurring domestic cleaning experience? |
| `srv_044` | Hand Washing & Line Drying | How is relevant fabric-care and hand-wash experience demonstrated without using the course test as history? |
| `srv_045` | Ironing & Wardrobe Organization | How is safe garment-care/wardrobe experience evidenced separately from the mock practical? |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | What evidence covers material-specific shoe care and limits/claims? |
| `srv_050` | Garden Bed Planting & Weed Control | What evidence covers the exact manual planting/weed scope, not chemical treatment or tree work? |
| `srv_051` | Compound Leaf Raking & Sweeping | What evidence covers compound cleanup and safe waste boundaries? |
| `srv_102` | Mobile Car Foam Wash & Vacuum | What evidence covers stationary exterior wash/vacuum work and runoff/site limits? |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | What evidence covers interior materials/extraction without vehicle-system work? |
| `srv_106` | Men's Doorstep Haircut & Beard Trim | What evidence covers the approved adult clipper/scissor scope and hygiene boundary? |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | What evidence covers braiding/dreadlock/weaving technique, product limits and consent? |
| `srv_109` | Bridal & Event Makeup Application | What evidence covers non-invasive adult makeup, hygiene and product handling? |
| `srv_122` | Event Photography & Portrait Shoots | What rights-cleared evidence demonstrates still-photography experience without unnecessary client media retention? |
| `srv_123` | Event Videography & Highlight Reel | What rights-cleared evidence covers video **and audio** experience, secure files and consent? |

### D07 — General instructor qualifications **[JOINT GATE]**

- **Decision:** define and approve who may teach common A/B material, the training preparation they require, and when a specialist co-instructor is required.
- **Rationale:** facilitation skill alone does not establish safe technical knowledge; an assessor/trainer must not imply authority to give legal, medical, electrical or other specialist advice.
- **Documented position:** no live instructor roster, authorization standard or calibration record is verified. Draft A/B modules include safety, customer protection, privacy, emergency and safeguarding topics.
- **Options:** (a) use one general trainer — lower cost, but may lack subject depth; (b) train a general facilitator and bring in qualified topic specialists for defined material — safer and modular, with higher scheduling cost; (c) defer modules lacking a competent instructor — slowest but avoids improvisation.
- **Risks:** unqualified advice, inconsistent emergency/safeguarding content, unapproved language adaptation, instructor coaching during scoring, or a single person marking their own unsupported claims.
- **Recommendation (not approved):** establish a train-the-trainer standard for A/B, limit instructors to material within demonstrated competence, use qualified specialists for high-consequence topics, and require refreshers when the programme version changes. Do not call an instructor a government-certified trainer unless independently verified.
- **Can owner decide alone?** **No.** Owner may set staffing policy, but competence standards require training/safety and applicable professional input.
- **Required professional review:** training designer; safety lead; legal/privacy/safeguarding reviewers for content they own; qualified emergency/first-aid specialist if those skills are taught; competent bilingual trainer/interpreter where used.
- **Pre-implementation work:** role descriptions, competence evidence, authorization register, conflict rules, practice delivery, version briefing, escalation boundaries and refresh triggers.
- **Cohort impact:** no delivery of a module without an authorized instructor and safe lesson plan; cohort size must match the available supervision and assessment capacity.
- **Service-activation impact:** instructor sign-off is not worker competence, `EXPERIENCE` verification, credential approval or service eligibility.

### D08 — Exact-service Layer C assessor qualifications **[JOINT GATE]**

- **Decision:** set evidence-based competence and authorization criteria for each C assessor, including who may score practicals and who independently reviews results.
- **Rationale:** a service-family label or experience teaching a neighbouring service does not prove ability to recognize the exact task’s safe/unsafe performance.
- **Documented position:** assessment draft requires exact-service competence; family similarity is insufficient. A2-E contains proposed C assessor-competence descriptions, but no actual authorized assessor roster or independent competence verification.
- **Options:** (a) one person teaches and assesses — low resource burden, but conflicts and confirmation bias; (b) a competent service instructor assesses, with a different independent evidence reviewer — feasible separation, still requires calibration; (c) independent instructor and independent assessor/reviewer — stronger checks, highest cost and capacity burden.
- **Risks:** unsupported pass, inconsistency, conflict of interest, inability to assess a critical control safely, or a reviewer taking decisions beyond their professional authority.
- **Recommendation (not approved):** require documented competence in the exact `srv_...` scope and hazards; permit teaching/assessment by one qualified person only if an independent authorized reviewer checks evidence and conflict controls. Use a second competent assessor for critical appeals or disagreements. Family-level similarity is not sufficient.
- **Can owner decide alone?** **No.** Exact-service competence criteria must be set with qualified technical/safety reviewers; the owner appoints and authorizes only after evidence exists.
- **Required professional review:** exact-service assessor for each of 14 C modules; safety and sanitation/chemical/electrical/wastewater/vehicle/privacy experts where applicable; assessment specialist for calibration.
- **Pre-implementation work:** competence rubric per exact service; verify qualifications/experience without inventing credentials; assessor register; calibration and double-score method; role/access and conflict policy; assessor refresh when content changes.
- **Cohort impact:** limited qualified assessors create a throughput bottleneck; do not combine different C services in a single assessment track without competent separate stations.
- **Service-activation impact:** each result must name the exact service, assessor and approved competence reference. Another service’s assessor or pass cannot clear it by family.

### D09 — Remediation, retakes and appeals **[OWNER CHOICE WITH REVIEW]**

- **Decision:** adopt fair remediation, attempt limits, scheduling, fees (if any), appeals, independent review, invalidation and record-preservation rules.
- **Rationale:** legitimate assessment failures need a learning route; unsafe valid results cannot be waived; an invalid test must not penalize a worker.
- **Documented position:** the assessment standard proposes an initial attempt plus two reassessments, targeted remediation, parallel forms, preserved prior attempts, independent procedural appeal and no unapproved retake fee/lifetime ban. These are unapproved proposals.
- **Options:** (a) fixed two retakes then pause — transparent, but may disadvantage a learner with access/language barriers; (b) individualized remediation and authorized further attempts after review — fairer, but requires staff and controls; (c) cap attempts with a structured exception/appeal — predictable, but needs independent oversight. A valid critical fail remains a failure for that attempt under every option.
- **Risks:** punitive exclusion; fee pressure; coaching; repeat exposure to unsafe assessment; overwriting/erasing prior attempts; appeals decided by the same person whose scoring is challenged.
- **Recommendation (not approved):** retain the proposed two reassessment attempts only as a planning default pending review; targeted remediation and a parallel form; a different assessor after a critical failure/appeal where feasible; preserve all attempts; allow an independent procedural appeal that can invalidate a flawed attempt and order a new one, but cannot waive a valid critical failure.
- **Can owner decide alone?** **Mostly for internal attempt policy**, but legal/worker-fairness review is required for fees, terms, accessibility and exclusion; qualified assessment review is needed for remediation validity.
- **Required professional review:** training/assessment specialist, operations/worker-support representative, accessibility reviewer and Ugandan legal/privacy adviser if fees, suspension, contract or data rights are involved.
- **Pre-implementation work:** written stages/timeframes; retake capacity and cost; independent appeal role; criteria for invalidation; safe remediation plan; accessible notice; immutable audit trail; fee policy explicitly approved or set to none.
- **Cohort impact:** planned attempts and remediation add instructor/assessor time; a single administrator must not promise a decision timeline without capacity.
- **Service-activation impact:** failed, pending, appealed or invalidated assessment holds only the affected module/service; a fresh pass does not erase the original attempt and cannot activate a worker by itself.

### D10 — Supported languages, translation and interpretation **[JOINT GATE]**

- **Decision:** select supported instruction/assessment languages and approve translation, interpreter competence, equivalence, terminology, accommodations and deferral rules.
- **Rationale:** safety decisions must be understood, not merely read; poor translation can change the risk rule or provide unintentional coaching.
- **Documented position:** English is the draft base language. No Luganda or Swahili translation is complete or approved. The assessment standard proposes oral/read-aloud/picture/practical routes and competent interpretation; defer if equivalent support is unavailable.
- **Options:** (a) English-only cohort — least cost, but excludes or disadvantages workers who cannot demonstrate comprehension in English; (b) trained interpreter for each supported session/assessment — adaptable, but adds time/cost and confidentiality needs; (c) translate and independently review core materials/banks — consistent repeat delivery, higher one-time cost and version burden; (d) combine reviewed translations with interpreters for accommodations — flexible but requires coordination.
- **Risks:** changed meaning of a critical rule, interpreter coaching, inaccurate legal/medical wording, inconsistent dialect, privacy disclosure or scoring language fluency rather than competence.
- **Recommendation (not approved):** owner chooses priority languages; use competent translators and independent bilingual reviewers for each scored form, with a qualified interpreter protocol and plain-language equivalents. Do not improvise legal/medical translations. Defer assessment if equivalent comprehension cannot be established.
- **Can owner decide alone?** **Partly.** Language priorities/budget are owner choices; equivalence and accuracy require bilingual, accessibility and relevant subject-matter review.
- **Required professional review:** trained translators/bilingual reviewers; accessibility specialist; assessment specialist; subject-matter/legal reviewer for safety-critical terms; privacy reviewer for interpretation records.
- **Pre-implementation work:** terminology glossary; translation/version IDs; independent back-check or equivalent review; interpreter confidentiality/no-coaching rules; cost/time; read-aloud and oral scoring standards; worker language choice.
- **Cohort impact:** interpretation can extend sessions and assessment blocks; plan one language stream at a time with one administrator and adequate interpreters.
- **Service-activation impact:** unsupported language is a hold, not failure or pass. No translated module/assessment supports eligibility until its exact version is reviewed and approved.

### D11 — Ugandan legal/regulatory and authority review **[PROFESSIONAL REVIEW + OWNER DISPOSITION]**

- **Decision:** obtain service-by-service determination of applicable licences, credentials, permits, registrations, business, sanitation, environmental, privacy, image/audio, venue and safeguarding requirements for the intended operating geography and exact scope.
- **Rationale:** the repository’s platform licence list is explicitly incomplete; a missing family gate is not a legal exemption. No legal opinion or authority response was obtained in this documentation task.
- **Documented position:** all 14 catalogue rows are `EXPERIENCE`; none of their families is in the current platform licence map. Drafts flag legal questions but do not state whether any law/permit applies. No Ugandan legal conclusion is made.
- **Options:** (a) rely on the absence of a platform licence gate — low effort, unacceptable legal/safety risk and expressly not a legal finding; (b) obtain Ugandan counsel and relevant authority input per exact service — more effort but defensible; (c) defer any service whose status remains unknown — conservative and may delay launch.
- **Risks:** unlawful operation, false assurance, worker/customer harm, mistaken exemption, or applying a generic family result to a narrower/different service.
- **Recommendation (not approved):** commission written Ugandan legal/authority review for each exact scope. Record question, source/authority, date, conclusion, limitations and reviewer. Unknown or conflicting answer remains `LEGAL_REVIEW_REQUIRED`/hold. Do not invent statutory requirements or exemptions.
- **Can owner decide alone?** **No.** The owner records business disposition but cannot make or represent professional legal advice or an authority’s determination.
- **Required professional review:** qualified Ugandan legal adviser and relevant issuing/local authorities; environmental/water/waste, health/sanitation, privacy/data, venue or safeguarding specialists as indicated. Specific referrals should be selected by counsel, not asserted here.
- **Pre-implementation work:** service-by-service scope memo and questions; identify competent authority; obtain written source-based review; determine evidence/authenticity/expiry policy where a credential applies; define review date and change triggers.
- **Cohort impact:** no live delivery or assessed cohort for a service if a lawful scope, required credential or permitted operating process is unresolved. Training design may continue without claiming clearance.
- **Service-activation impact:** legal uncertainty blocks the exact service. No absence from `REGULATED_TRADES` may be coded or described as exemption; any legal status is independent of training and catalogue `EXPERIENCE`.

### D12 — Technical, operational and safety review **[JOINT GATE]**

- **Decision:** approve exact work boundaries, tools/products/PPE, stop-work conditions, safe simulations, customer-property controls, emergency/referral contacts and actual waste/water/runoff/venue processes before any cohort or service.
- **Rationale:** a written lesson cannot validate a chemical, sanitation method, electrical boundary, disposal path, equipment set or emergency response. “Approved route” in a draft is a prerequisite label, not a verified service.
- **Documented position:** no professional safety inspection or technical sign-off has been performed. Drafts require inert simulations, no live hazardous materials and deferral if a route is unavailable. Service concerns include cleaning chemicals/sharps, laundry water, ironing/electrical faults, gardening utilities/waste, car washing runoff/water-power, grooming sanitation/sharps, photo/video consent/data/egress.
- **Options:** (a) adopt the generic draft controls — low effort, but not sufficiently validated; (b) obtain exact-service reviews and name/test real operational paths — more work, safer and auditable; (c) remove risky activities from actual scope while retaining all 14 design candidates — may be a temporary operating boundary, not a catalogue edit or approval.
- **Risks:** unsafe practical demonstration, unknown disposal contact, unavailable emergency escalation, customer property damage, poor hygiene, unauthorized wastewater discharge, unsafe electrical/vehicle work, or a trainer improvising a referral.
- **Recommendation (not approved):** conduct independent review by named service-technical and safety professionals; define conservative task boundaries; verify operational contacts and venue/equipment; retain “do not start/defer” as the rule until the relevant route is genuinely approved and tested. Use only inert stations for assessment.
- **Can owner decide alone?** **No.** Owner sets operating tolerance and funds controls; professional safety/technical review is necessary for methods and equipment.
- **Required professional review:** exact-service experts; safety lead; chemical/product and sanitation experts; electrical/vehicle specialists where relevant; wastewater/environmental and waste-management review; safeguarding; privacy/venue review for still/video/audio; local operations owner for actual contact routes.
- **Pre-implementation work:** per-service hazard/control sheet; approved product/equipment/PPE list; safe-station test; emergency/stop/report route with named owner; water/runoff/waste disposal route; child/vulnerable-person and customer-property procedures; incident pause/rollback triggers.
- **Cohort impact:** no live cohort until safe room/equipment and actual support routes are ready. One administrator cannot also provide specialist instruction, observe every learner and independently review every record without capacity planning.
- **Service-activation impact:** any unresolved critical control, equipment, venue, disposal or operational route holds that exact service, regardless of course score; no service is made ready by having a draft module.

### D13 — Attendance and trusted evidence **[JOINT GATE]**

- **Decision:** approve the identity-bound attendance source and evidence integrity standard, including session/version, instructor, start/end, participation, language, make-up and correction controls.
- **Rationale:** attendance is a prerequisite distinct from learning; local ticks, elapsed time, screenshots or worker-entered claims cannot establish trusted participation.
- **Documented position:** the Android ticks are local study notes. The worker review request accepts no module flags/scores/evidence; Firestore denies client writes; training `APPROVE` is currently refused pending a trusted course/attendance source. A2-D lists proposed fields only.
- **Options:** (a) manual spreadsheet/sign-in sheet — inexpensive, but identity/version/tamper/audit weaknesses; (b) controlled server-side register with authenticated staff, timestamps, audit and worker acknowledgement — stronger, but requires design/security/testing; (c) use a trusted external learning platform and verify its identity/evidence link — may save engineering, but adds supplier, privacy, integration and reliability review.
- **Risks:** false attendance; wrong worker binding; absent or stale evidence; staff/client edit; untracked make-up; sensitive data collection; global completion inferred from local notes.
- **Recommendation (not approved):** design a minimal trusted source linked to authenticated worker UID, course/module/version, session date/time/duration, instructor, delivery mode/language/interpreter, participation, make-up and immutable correction/audit event. Do not use local note ticks or free-text references as evidence. Keep backend fail-closed until the source is designed, implemented and tested under a separate authorization.
- **Can owner decide alone?** **No.** Owner decides what evidence is acceptable; engineering/security/records professionals must design and test integrity, access and audit.
- **Required professional review:** security/engineering; training operations; privacy/data-protection; accessibility/language reviewer; records custodian.
- **Pre-implementation work:** data-flow and schema design; threat model; role-scoped write path; audit/time/version; worker correction process; failure/duplicate/partial attendance tests; approved record retention; no test or fake production evidence.
- **Cohort impact:** no completion or trusted attendance can be claimed until system is ready; if identity/system evidence is unavailable, pause/hold and repeat validly rather than infer.
- **Service-activation impact:** attendance is necessary only within its approved course path and never proves skill, `EXPERIENCE`, legal status, per-service eligibility or activation. Missing evidence blocks downstream completion.

### D14 — Privacy, access, retention and correction **[JOINT GATE]**

- **Decision:** approve data purpose, minimization, access roles, evidence storage, worker rights/correction, retention/deletion, audit and incident handling for attendance, answers, practical observations, `EXPERIENCE` references and media.
- **Rationale:** assessment and experience evidence can reveal worker performance, identity, customer home/media, language/disability accommodations or third-party references. Collection without a defined need increases harm and legal risk.
- **Documented position:** A2-D/A2-E show proposed logical fields, not an implemented schema or retention policy. They recommend avoiding duplicate NIN/KYC/guarantor data and raw audio/video by default. No A2-F evidence is collected.
- **Options:** (a) retain full raw assessments/media — high audit detail but high privacy/access/storage risk; (b) retain minimal structured observations and limited references — lower exposure, but evidence adequacy must be validated; (c) separate identity, credential, attendance and performance stores with least-privilege links — stronger purpose boundaries, more implementation work.
- **Risks:** excessive admin access, leakage of identity or customer material, indefinite retention, worker unable to contest an error, cross-purpose use, or a reference/video stored without consent or lawful basis.
- **Recommendation (not approved):** use purpose limitation and data minimization; store references rather than duplicate sensitive source files where legally and operationally sufficient; separate identity/guarantor/external credential data from training evidence; least privilege, audit, secure access, retention/deletion schedule and correction/appeal before collection. Do not retain raw media by default.
- **Can owner decide alone?** **No.** The owner sets purpose and business retention needs; privacy/security and competent legal review must validate handling and rights.
- **Required professional review:** privacy/data-protection professional; security engineer; Ugandan legal adviser; records custodian; safeguarding specialist for any child/vulnerable-person data; accessibility expert for accommodation data.
- **Pre-implementation work:** data inventory and purpose; lawful basis/notice/consent as advised; role matrix; access log; storage and transfer review; retention/deletion and legal-hold rules; DSAR/correction flow; breach handling; media/reference minimization.
- **Cohort impact:** do not collect real assessments, IDs, references or customer media until notice, access, retention and correction are approved and implemented. Use inert scenarios only in design reviews.
- **Service-activation impact:** privacy sign-off does not prove competence; if lawful evidence cannot be obtained or handled safely, keep that evidence/service on hold instead of lowering the service gate.

### D15 — KYC, guarantors, training, `EXPERIENCE`, exact-service eligibility and activation **[JOINT GATE]**

- **Decision:** define the policy and later technical enforcement connecting (without conflating) identity/KYC, guarantor review, general and service-specific training, prior `EXPERIENCE`, external credentials, exact-service eligibility and account activation.
- **Rationale:** the current application has a global training/activation path, while the design requires independent exact-service competence. Mixing these states can allow a global completion marker to imply competence across 14 services.
- **Documented position:** KYC and guarantor submissions/reviews are separate. Guarantor approval mirrors `guarantorStatus` to an existing `worker_kyc` record; inspected training-review/activation code checks approved KYC and global training but does not directly query guarantor status. The activation callable requires `worker_kyc.status == APPROVED` and `worker_training.status == COMPLETED`, then sets a provider-level `isActivated`. The quote path requires an activated provider and approved KYC, applies the existing family-key licence gate where applicable, and does not directly check a per-service result. The current training approval remains fail-closed. These are source facts, not approval to change code.
- **Options:** (a) keep one global training-completion marker as sufficient for all services — lowest implementation cost, but cannot evidence competency across 14 services and is not recommended for per-service authorization; (b) retain an account-level activation but add an exact-service eligibility prerequisite at the service/quote boundary — makes scope explicit but needs a separately reviewed fail-closed design; (c) separate account activation and exact service activation decisions — clearer audit boundaries, more workflow complexity; (d) leave all training/activation logic unchanged pending owner/legal/engineering review — preserves current behaviour but does not solve per-service readiness.
- **Risks:** KYC approval silently treated as guarantor approval; one internal pass treated as licence or experience; global completion used for 14 services; per-service assessment inheritance; activation/quote path permits a service with no exact-service evidence; false claim that missing platform licence key means legal exemption.
- **Recommendation (not approved):** preserve separate records and decisions. Require a distinct, fail-closed exact-service eligibility decision for every service ultimately offered; retain account-level activation as a separate operator action. Confirm the guarantor-to-KYC policy dependency. Do not map service results to a global `COMPLETED` bit as competency across 14 services. Keep current backend training approval fail-closed until trusted evidence is designed, implemented and tested in an authorized later milestone.
- **Can owner decide alone?** **No.** The business owner defines the desired policy; verification/operations, legal/privacy and security/engineering must jointly specify dependencies and demonstrate fail-closed enforcement before implementation.
- **Required professional review:** product/business owner; KYC/guarantor verification owner; training owner; Ugandan legal adviser; privacy/security; backend/Android engineering; service-eligibility/quote operations; safety and exact-service experts.
- **Pre-implementation work:** dependency/state diagram; decide whether guarantor approval is a required condition and validate current flow; specify distinct statuses and authoritative evidence; exact-service decision policy; threat model and migration/backward compatibility; tests for missing/unconfirmed evidence, wrong service, stale result, cross-service attempt and global completion; independent security review. No code change is authorized by this register.
- **Cohort impact:** even an approved cohort records no app completion/approval until the separate trusted source exists; training delivery and learning do not activate workers. A small group is only a costing assumption, not cohort authorization.
- **Service-activation impact:** account activation must not by itself mean all 14 service modules passed. A service can proceed only on its own exact ID after the required internal, `EXPERIENCE`, legal/credential, safety/operational and privacy gates are satisfied and the future enforcement is tested. No automatic March 2027 approval.

## 4. Separate gates — no decision substitutes for another

| Gate | Required evidence/decision | What remains blocked if absent |
|---|---|---|
| **G1 — Curriculum approval** | Owner-approved, versioned objectives, scopes/exclusions, durations, materials and change control after professional review. | Live delivery of that version. |
| **G2 — Cohort delivery authorization** | Named qualified instructors/assessors, approved language/materials, safe venue/equipment, operational contacts, attendance plan and cohort capacity; all necessary professional reviews for the activity. | Starting a live cohort or practical station. |
| **G3 — Trusted attendance** | Identity-bound, versioned, time-stamped, role-controlled and auditable attendance/participation/make-up evidence, designed, implemented and tested. | Any completion claim; local ticks or screenshots do not substitute. |
| **G4 — Assessment records** | Approved item bank/rubrics/checkpoints, valid attempt and immutable score/critical results, assessor competence and language/accommodation record. | Summative module outcome; missing/invalid evidence is hold. |
| **G5 — Internal training completion** | All required A/B modules and the exact requested C module pass approved attendance, knowledge, critical and practical rules; independent authorized evidence review. | Internal training outcome only. This is not licence, KYC, experience, eligibility or activation. |
| **G6 — `EXPERIENCE` approval** | Separate owner-approved evidence method and exact-service review/disposition for the worker-service pair. | Any downstream decision requiring `EXPERIENCE`; training practical does not substitute. |
| **G7 — Service-specific eligibility** | Per exact `srv_...` ID, required internal outcome plus separate experience, legal/credential, safety/operational, privacy/venue and other applicable gates; reviewed fail-closed enforcement. | Offer/quote/acceptance for that exact service. No result transfers across services. |
| **G8 — Worker activation** | Separate authorized administrator action after current identity/KYC, guarantor dependency as decided, global platform prerequisites and tested security controls. | Account activation. Even activation does not automatically approve 14 services. |

A global completion marker is not proof of service competency. Preparation is not authorization to deliver. All 14 remain in design; March 2027 pilot entry is a new per-service go/no-go decision after these gates, not a date-driven default.

## 5. Delivery time and UGX budget estimates — planning only

**These are internal planning estimates, not supplier quotations, market-rate findings, approved fees or delivery authorization.** No supplier rates, venue quotes, actual payroll, translation quote, route cost, cohort size or safe equipment inventory was verified. Use an actual procurement/payroll estimate before scheduling. The estimates exclude one-time legal, safety, curriculum-development and technical-review costs; those reviews are prerequisites, not optional add-ons. Add 10% contingency to the lean scenario and 15% to the comprehensive scenario.

### Time assumptions

- Draft contact: A+B **15 hours**; one C adds **1.25–3.5 hours**. Illustrative mid-point C is 150 minutes, so A+B+C = **17.5 contact hours**.
- Additional observed practical assessment planning allowance (not approved): A/B **3 hours per learner** (18 modules × about 10 minutes each); C **1.5–3 hours per learner**, 2 hours at the 150-minute example. Practical observation is additional to draft contact time.
- Knowledge checks are described as part of the draft lessons, but a separate standardized exam duration is not approved; include additional time if the final bank needs it. Retakes add time/cost.
- One person seeking A+B: about **18 contact + practical hours**, before breaks/travel and roughly 4 hours of admin/evidence handling in the lean estimate. A+B+one typical C: about **22.5 contact + practical hours**, before breaks/travel and about 5 hours of admin. One service C only; no 14-service assessment path is assumed.
- Six-person small group assumes all six take **the same C service**. A/B practicals are still individually observed. Mixed C services require distinct qualified trainers/assessors and separate time/materials. One administrator coordinates records; that administrator is not assumed to also be a qualified trainer, safety expert or assessor.

### Costing assumptions

| Cost input | Lean estimate assumption | Comprehensive estimate assumption |
|---|---:|---:|
| A/B trainer | UGX 60,000/hour | UGX 120,000/hour |
| A/B practical assessor | UGX 75,000/hour | UGX 150,000/hour |
| Exact-service C instructor/assessor | UGX 100,000/hour | UGX 200,000/hour |
| Administrator/records coordinator | UGX 35,000/hour | UGX 65,000/hour |
| Venue | UGX 20,000/hour | UGX 60,000/hour |
| Interpreter, if full interpretation is needed | UGX 50,000/hour | UGX 75,000/hour |
| Travel / local transport | UGX 150,000 individual A+B; UGX 210,000 A+B+C; UGX 350,000 six-person cohort | UGX 400,000 individual A+B; UGX 550,000 A+B+C; UGX 1,200,000 six-person cohort |
| Materials/equipment allowance | UGX 150,000 common A/B individual; UGX 250,000 group; C about UGX 250,000 individual or UGX 200,000/learner group | UGX 450,000 common individual; UGX 750,000 group; C about UGX 600,000 individual or UGX 500,000/learner group |

Rates are transparent modelling inputs only; exact-service equipment can differ materially (for example, camera/video, car-wash setup, grooming sanitation or dedicated wastewater controls). The lean case assumes an approved existing venue/kit and English-capable participants; it is not an acceptable reason to assess in an unreviewed language. The comprehensive case includes live interpretation and bilingual material QA allocation but **not** the one-time translation of the complete course library.

### Scenario totals (UGX, rounded)

| Scenario | Contact / observed practical time | Lean option | Comprehensive option |
|---|---|---:|---:|
| One learner, A+B | 15h contact + 3h A/B practical; approx. 4h admin lean / 6h comprehensive | **UGX 2.12m** (English-led) | **UGX 9.09m** (bilingual interpretation, co-facilitation, higher staffing/venue) |
| One learner, A+B + one C (150-min C example) | 17.5h contact + 5h observed practical; approx. 5h admin lean / 8h comprehensive | **UGX 3.09m** (English-led; C-specific instructor/equipment) | **UGX 12.51m** (bilingual, exact-service instructor and separate assessor) |
| Six learners, A+B + same one C (150-min example) | 17.5h group contact + 30 assessor-hours (18 A/B + 12 C practical); approx. 12h admin lean / 18h comprehensive | **UGX 7.56m total**; about **UGX 1.26m/person** (English-led) | **UGX 29.73m total**; about **UGX 4.96m/person** (interpreted, higher assessor/venue/material allowance) |

Lean totals include staff, venue, transport, equipment/materials, administrator and contingency. Comprehensive totals include those plus safety co-facilitation, qualified C instruction, separate assessors, full interpretation and a cohort-level bilingual-material QA allocation. **Interpretation sensitivity:** if a learner needs full interpretation in the lean individual scenario, add about UGX **0.99m** for A+B (18h × 50k plus 10%) or about **UGX 1.24m** for A+B+C (22.5h × 50k plus 10%). For the six-person same-C cohort, full interpretation across 47.5 room-hours adds about **UGX 2.61m** including contingency, taking the lean estimate to about **UGX 10.17m total / UGX 1.70m per learner**. Interpretation hours should be recalculated against the actual stations and group schedule.

**Translation setup outside cohort totals:** an unquoted planning envelope of approximately **UGX 8–25m per target language** for professional translation and independent review of the current A/B/C draft material is a rough scoping allowance only; the final question bank is not written and will add words/review. Two languages may require a materially larger budget. Count final approved words, brief translators and obtain real quotes before committing. This allowance is not a supplier quote and does not claim Luganda or Swahili translations exist.

**Calendar/capacity note:** a six-person same-C cohort uses one teaching stream (about 2–3 contact days) and a single station needs roughly 30 assessor-hours for individual A/B and C practicals (about four additional 7.5-hour assessor days), excluding breaks, retakes and setup. With one administrator, schedule one cohort at a time and do not assume that group instruction removes individual assessment time or permits parallel service decisions.

## 6. Next milestone — still documentation/design first

1. Obtain recorded owner decisions on D01–D10 and D15; appoint competent legal, technical, safety, privacy, sanitation, language and assessment reviewers for D04/D06–D14.
2. Commission service-by-service legal and professional review; retain unresolved items as holds and preserve all 14 design candidates.
3. Reconcile all 122 checkpoint rows to source conditions; resolve `NOT_OBSERVED`; approve item-bank blueprint and assessment validation approach; define each service’s separate `EXPERIENCE` decision.
4. Only after those decisions, prepare a separate evidence-contract and fail-closed technical design for owner/security review. Acceptance tests should prove that missing/unconfirmed attendance or assessment cannot complete training, no service result transfers to another, and global completion cannot clear an exact-service eligibility check.
5. Implement only with separate authorization, privacy/security review and tests. Until trusted evidence is designed, implemented and tested, keep backend training approval fail-closed. No code, rules, catalogue, PRD, worker state, training record or activation is changed by A2-F.

**A2-F decision status:** all 15 decisions are presented for review; no new curriculum, assessment, legal, professional, experience, cohort-delivery, pilot, eligibility or activation approval is recorded here.
