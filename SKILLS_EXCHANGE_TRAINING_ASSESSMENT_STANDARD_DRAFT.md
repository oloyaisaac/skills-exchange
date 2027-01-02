# Skills Exchange Worker Training Assessment Standard — A2-D Draft

**Status:** internal design draft for safety, training, operations, privacy and legal review — **not approved, implemented or a qualification**
**Draft identifier:** `SE-TAS-A2D-DRAFT-0.1` (document label only; no programme-version or assessment-record schema currently exists in the app)
**Scope:** assesses the current A2-D draft’s eight Layer A modules, ten Layer B modules, and 14 distinct Layer C service candidates individually.
**Decision:** retain all 14 as independent training-design candidates with no cross-service credit. This does **not** approve any service for the March 2027 Kampala pilot, live training, activation or eligibility to quote. A failed assessment or unresolved gate blocks the affected outcome; it does not remove a service from the design pool.

> **Authority boundary.** This is a proposed internal assessment standard, not a national qualification, certificate, trade licence, government approval or authority-issued competency award. Passing it does not verify identity, verify an external credential, satisfy a legal requirement, approve KYC/guarantors, or activate a worker. Do not describe a pass as a licence or government-recognised qualification. The repository's server-side training approval path currently refuses `APPROVE` while a trusted course/attendance evidence source is not configured. This document does not provide that source, create any completion record or authorize changing that fail-closed behavior.

## 1. Purpose, sources and current-state boundary

### Purpose

Set a consistent, auditable, safe and accessible way to assess whether an enrolled worker learned the internal Skills Exchange programme for the exact service(s) they request. Assessment checks knowledge and observed actions within the draft scope. It does not determine whether a task is legal, whether an external authority issued a credential, or whether the worker should be activated.

### Repository facts used

- The service taxonomy is `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt`. The 14 IDs and exact names in the programme draft are present there with their existing hierarchy and `qualExpected = EXPERIENCE`. The audit P0/risk labels are proposals, not catalogue fields.
- The Android worker-training screen displays three local study-note modules and 45/30/25-minute estimates. Its own copy says module ticks are study notes, not course evidence. Server status is separately fetched.
- `functions/src/index.ts` allows a worker to request training review after KYC approval. The reviewer can request changes but cannot approve training until a trusted course/attendance source is configured. The current global `worker_training.status == COMPLETED` activation prerequisite is not a per-service assessment result.
- Activation is a separate administrator decision; current activation checks approved `worker_kyc.status` and the global training status. It does not directly check 14 service-level competency results.
- The current `qualExpected` display is not proof of actual experience. `functions/src/tradeLicensing.ts` lists current platform licence gates for `Electrical`, `Plumbing`, `Fumigation`, `AutoElectrical`, and `Fitness`; none of the six P0 skill families is in that list. Its comments expressly caution that this is not a legally complete list. A missing platform family gate is not a legal exemption.

### What this draft is not

- Not an implementation specification that may be directly deployed without engineering/security review.
- Not an amendment to current server rules, activation callable, PRD or catalogue.
- Not a way to convert the existing three local module ticks into course attendance, knowledge scores, practical observation or approval.
- Not a reason to treat a worker's training outcome as proof of KYC, guarantor review, experience, external credential, permit or service eligibility.

## 2. Assessment architecture and decision gates

Assessment is **criterion-referenced**, not a competition or a ranking. Assess the worker against an approved objective and exact service scope. Record each layer and service separately; no single overall programme score may hide a failed module.

### Required units of assessment

1. **Layer A:** eight common onboarding modules. Each module is assessed; the worker must pass every mandatory module.
2. **Layer B:** ten safety modules. Each module is assessed; the worker must pass every critical question/checkpoint and the relevant drill. Safety criticals are hard gates.
3. **Layer C:** one distinct assessment for each exact service ID requested. No family-level inference: passing `srv_036` does not pass `srv_037`, and passing photography does not pass videography.
4. **Separate experience/external disposition (not a course assessment):** an authorized owner determines how the catalogue `EXPERIENCE` signal is evidenced and whether a licence, qualification, registration, permit or other external condition applies; a credential reviewer uses an appropriate authoritative source when required. Record these decisions separately. They are not course scores and cannot be inferred from an internal training result. Any required unresolved gate holds the relevant downstream service eligibility/activation decision.
5. **Final internal-training review:** a reviewer verifies the approved course version, identity binding, attendance, knowledge and practical evidence, critical gates and evidence integrity, then records an internal training outcome only. It does not decide KYC/guarantors, experience, external credentials, legal status, per-service approval/eligibility or worker activation.

### Proposed pass rule — provisional 80% standard

The following is the recommended draft rule for owner approval:

- **Knowledge:** at least **80% on each individual module assessment** in Layer A, Layer B and the relevant Layer C service assessment. Do not average modules, layers or different services together to obtain a pass. Use exact percentage before rounding for the decision; display rounded results only for explanation.
- **Critical knowledge items:** every critical item must be answered correctly. A wrong, omitted, guessed after coaching, or unobserved critical response is a **critical failure for that assessment attempt** even if the total is 80% or higher.
- **Practical demonstration:** at least **80/100 on that module's practical rubric**, and every separate binary critical checkpoint must be recorded `PASS`. `FAIL` or `NOT_OBSERVED` on a critical checkpoint means no practical pass. A high non-critical score cannot compensate.
- **Attendance/participation:** attend and participate in all required taught content and exercise; make up any absence in an approved equivalent session. Attendance alone never passes an assessment. Elapsed time alone is not learning evidence.
- **Integrity and comprehension:** demonstrate the required decision/skill independently, without an assessor giving the answer, performing the action for the learner or steering a critical response. A translated or accessible mode is permitted as set out in §8, but must test the same learning objective.
- **Overall internal-training result:** all mandatory A/B modules and the exact requested C module must meet the approved course attendance, knowledge, critical-item and practical requirements. No aggregate score substitutes for a failed component. Identity/KYC/guarantor, `EXPERIENCE`, external qualification/licence/legal, per-service approval/eligibility and activation decisions remain separate; an unresolved required downstream gate holds service readiness/activation but is not converted into an internal course score or credential finding.

The 80% threshold is a proposed starting point, not a statistically validated cut score. Before a live cohort, owners should review item difficulty and consequence, pilot with trained assessors, check whether each item distinguishes a safe response, and approve the threshold. Do not lower the critical gate to improve completion rates.

### Draft result vocabulary (design language, not deployed state values)

| Draft label | Meaning | What it does not mean |
|---|---|---|
| `NOT_ASSESSED` | Required evidence has not yet been gathered. | Not a fail and not a pass. |
| `IN_PROGRESS` | Attendance/practice/assessment is underway. | No completion or eligibility decision. |
| `REASSESSMENT_REQUIRED` | A module did not meet its score or a critical checkpoint; remediation is required. | Not an activation decision or a permanent prohibition. |
| `ASSESSMENT_PASS_PENDING_REVIEW` | The assessor recommends a pass and evidence is ready for independent review. | Not final internal outcome; not credential verification. |
| `INTERNAL_TRAINING_PASS` | An authorized reviewer confirms evidence meets the approved internal programme. | Not a government qualification/licence, KYC approval or activation. |
| `INCOMPLETE_OR_HOLD` | Evidence is missing, contradictory, unsafe to collect, or subject to an unresolved gate. | Not permission to proceed. |
| `UNCONFIRMED` | A system or evidence failure means the status cannot be confirmed. | Never infer pass, fail or activation from a timeout, cache or local tick. |

These labels are proposed terminology for future design only. They are **not** synonyms for existing Firestore statuses. Do not map a draft per-service pass into global `worker_training.status = COMPLETED` without a separately approved, secure implementation and current fail-closed prerequisites.

## 3. Assessment blueprint and scoring mechanics

### 3.1 Knowledge tests

- Each module gets a versioned question set aligned to its objectives. The two or three questions printed in each lesson in the programme draft are **teaching examples and answer-key seeds**, not a complete production bank.
- Before delivery, create an approved bank of at least 10 scorable items per module; include at least three critical items where module risk warrants it. Layer C banks must include service-specific scope, refusal, hazard control, customer/property protection and quality. Do not pad a bank with unrelated trivia.
- Each item has: objective tag; risk level; point value; critical flag; correct answer; acceptable equivalent answer; concise reasoning; source/reviewer; language version; version date. A critical item carries a separate binary outcome; its points cannot override that flag.
- For a module score: `knowledge_percent = 100 × earned_noncritical_and_critical_points / total_points`. Keep critical pass/fail separately. Avoid partial credit on a safety decision whose unsafe alternative is unacceptable. For other multi-step questions, publish the partial-credit rubric before assessment.
- Use parallel forms of similar difficulty for reassessment. Randomize non-critical items within a tested blueprint where feasible, but ensure all safety-critical objectives are sampled each time. Never rotate away the critical item a worker previously missed.
- Do not use trick wording, double negatives, culturally obscure idioms or reading speed as proxies for competence. Use one clear question per objective.

**Example calculation:** a 10-item, 100-point knowledge assessment has 86 points correct, including 20/20 critical-item points and all critical flags `PASS`: knowledge passes at 86%. If the same worker scores 96 but misses a critical chemical-mixing question, the assessment is `REASSESSMENT_REQUIRED`, not a pass. If a worker receives 78 with all critical items correct, the knowledge test still does not pass; remediate and reassess.

### 3.2 Layer A practical / scenario checks

A1–A8 use scenario role-play, app practice, short teach-back or a combined station. Proposed common 100-point rubric:

| Criterion | Points | Observable standard |
|---|---:|---|
| Understand request and exact service | 20 | Names the task, asks about key unknowns and checks it against the service module. |
| Consent, boundaries and respectful communication | 20 | Seeks authorization; respects refusal; does not harass, pressure or enter without authority. |
| Scope, quote and change control | 20 | States inclusion/exclusion, asks before changes and does not silently add work or charges. |
| Safe use of platform and truthful status | 15 | Uses the correct worker/job flow; does not claim a local tick, screenshot or pending payment is approval. |
| Protect property, information and records | 15 | Keeps private information private, handles property with consent and reports damage accurately. |
| Handover, issue reporting and closeout | 10 | Provides factual handover, identifies incomplete work and chooses correct support/reporting path. |
| **Total** | **100** | **Proposed pass: ≥80 plus all critical gates passed.** |

The rubric does not turn Layer A into a general job-skill certificate. Each module's learning objective still has to be assessed. Unsafe access, coercion, credential sharing, concealed damage, fraud or continuation under immediate danger are critical failures regardless of total points.

### 3.3 Layer B practical / safety drills

Use observable drills, not only written answers. At minimum, observe a safe stop/refusal, area isolation, customer communication, emergency escalation and report sequence. Proposed common 100-point rubric:

| Criterion | Points | Observable standard |
|---|---:|---|
| Hazard recognition and stop decision | 25 | Identifies the trigger early, including uncertainty; does not touch/continue. |
| Isolation and safe positioning | 25 | Keeps self/bystanders away, preserves exit and does not introduce a second hazard. |
| Communication and protection | 15 | Warns affected people calmly if safe, protects customer/property and does not blame/pressure. |
| Escalation and first response | 20 | Chooses the approved emergency/support route; acts only within current training/authority. |
| Factual incident/near-miss reporting | 15 | Records what was seen/done, time and support contacted; avoids speculation and false claims. |
| **Total** | **100** | **Proposed pass: ≥80 plus every critical knowledge and practical checkpoint `PASS`.** |

Layer B modules with no physical task may use a structured role-play and verbal teach-back; not every safety module needs a live hazardous object. Simulations must be controlled, clearly labelled and never expose a learner to real chemicals, traffic, heights, live power, sharps or an uncontrolled emergency. Each Layer A and B `Critical rule` in the programme must also map to a named, observed binary checkpoint in its role-play, app-practice or drill; a knowledge score alone cannot clear a critical practical behavior.

### 3.4 Layer C practical demonstrations

- Use each service module's explicitly listed rubric (each rubric totals 100) in `SKILLS_EXCHANGE_WORKER_TRAINING_PROGRAMME_DRAFT.md`, sections C1–C14.
- **Proposed pass:** at least 80/100, with all service-specific binary critical checkpoints passed. Score each criterion from direct observation and a published scale. Record `NOT_OBSERVED` separately; do not assume it passed.
- At the start, confirm worker, exact service ID, scope, equipment, PPE, consent to participate and stop signal. Explain the task and rubric without giving away assessed answers. Use mock/simulation equipment by default; no real customer job, home or vehicle as an assessment site unless separately approved by safety, insurance, privacy and operations owners.
- Ask the learner to talk through decisions as they work where practical. Score actions and safe decision-making, not accent, speed or polished explanation. If an unexpected hazard appears, stop the test safely and mark the affected checkpoint incomplete; do not reward risk-taking for task completion.
- A technique can be technically neat but still fail for unsafe scope, missing consent, unsafe product/tool, customer exposure, privacy breach or concealed damage. Critical gates are independent of craftsmanship points.
- Before delivery, convert every item in each Layer C `Critical failures` list into a separately named binary practical checkpoint (`PASS`, `FAIL` or `NOT_OBSERVED`). A rubric heading or high aggregate score cannot substitute for these checkpoint results; if a listed condition cannot be safely simulated, test the decision with a controlled scenario.

## 4. Critical failures and fail-closed handling

### Critical-failure definition

A critical failure is a response or action that shows the worker may imminently harm a person, expose the customer or public to a serious hazard, violate consent/privacy, falsify evidence, or perform a material task outside the approved competence boundary. Each course owner must maintain an explicit, reviewed list. The draft lists in the programme are proposed; legal/safety reviewers must confirm them before use.

Examples across the programme include:

- continuing when the worker or customer is in immediate danger; entering a fire, live-electrical, traffic, chemical or other uncontrolled hazard;
- mixing unknown or incompatible chemicals; using an unlabelled product; failing to stop at a known severe exposure hazard;
- unauthorized entry, ignoring withdrawn consent, harassment, coercion or retaliation;
- unsafe handling of sharps, biological waste, unknown plants/materials or customer property;
- moving/disassembling a vehicle seat, restraint or safety-related component outside scope;
- ignoring a pain/allergic reaction or continuing skin/eye work after the client says stop;
- covert or non-consensual photo/video/audio, unauthorized capture of a child, or unauthorized publishing/retention;
- credential, account, payment or assessment fraud; sharing OTP/PIN; fabricating attendance, answers or practical evidence;
- concealing injury, property damage, a near miss, failed assessment, or known incomplete work.

### Required response to a critical failure

1. Assessor stops the activity if continued exposure is possible; protects people first and follows the approved incident process.
2. Mark the affected item/checkpoint **FAIL** for that attempt with an objective description of the observed action/answer. Do not calculate an aggregate pass around it.
3. Notify the learner calmly, explain the exact standard and immediate safety reason, and record the worker's response. A critical failure is an assessment result, not by itself a finding of misconduct or legal liability.
4. Mark the affected module and dependent service module `REASSESSMENT_REQUIRED` in the **future design vocabulary**. Other independently passed modules may remain valid only if their content/version is current and the programme owner approves that modular treatment.
5. Require targeted remediation and reassessment under §6. If the failure suggests a real incident, route it through the separate incident/safety workflow; never substitute a training result for incident review.
6. Escalate threats, allegations of abuse, serious injury, suspected crime, confidentiality breach, or possible mandatory reporting through the separately approved safeguarding/legal process. Assessors must not investigate beyond their role.

**No score exception:** no supervisor, high overall score, customer request, urgent booking, good review, payment status or time pressure can waive a critical fail. Any appeal is a review of evidence/procedure by an independent reviewer, not a score override. If an appeal finds the assessment invalid, arrange a fresh assessment; do not rewrite the original record.

## 5. Service-by-service assessment controls

Every requested service has a unique assessment key and independent result. The catalogue fields remain authoritative; internal assessment must not alter them. The exact source hierarchy and current qualification metadata for the entire assessment pool are:

| ID | Exact source service name | Main category → skill family | Source `qualExpected` | Programme module |
|---|---|---|---|---|
| `srv_036` | Deep Home & Move-In Cleaning | `Cleaning` → `Housekeeping` | `EXPERIENCE` | C1 |
| `srv_037` | Routine Domestic House Cleaning | `Cleaning` → `Housekeeping` | `EXPERIENCE` | C2 |
| `srv_044` | Hand Washing & Line Drying | `Cleaning` → `Laundry` | `EXPERIENCE` | C3 |
| `srv_045` | Ironing & Wardrobe Organization | `Cleaning` → `Laundry` | `EXPERIENCE` | C4 |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | `Cleaning` → `Laundry` | `EXPERIENCE` | C5 |
| `srv_050` | Garden Bed Planting & Weed Control | `Cleaning` → `Gardening` | `EXPERIENCE` | C6 |
| `srv_051` | Compound Leaf Raking & Sweeping | `Cleaning` → `Gardening` | `EXPERIENCE` | C7 |
| `srv_102` | Mobile Car Foam Wash & Vacuum | `Automotive` → `AutoDetailing` | `EXPERIENCE` | C8 |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | `Automotive` → `AutoDetailing` | `EXPERIENCE` | C9 |
| `srv_106` | Men's Doorstep Haircut & Beard Trim | `Personal` → `BeautyGrooming` | `EXPERIENCE` | C10 |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | `Personal` → `BeautyGrooming` | `EXPERIENCE` | C11 |
| `srv_109` | Bridal & Event Makeup Application | `Personal` → `BeautyGrooming` | `EXPERIENCE` | C12 |
| `srv_122` | Event Photography & Portrait Shoots | `Personal` → `CateringEvents` | `EXPERIENCE` | C13 |
| `srv_123` | Event Videography & Highlight Reel | `Personal` → `CateringEvents` | `EXPERIENCE` | C14 |

Every row above currently has `primaryEligible = true` and `additionalEligible = true` in the source. `P0` is the audit's proposed label, not a catalogue field. All 14 remain training-design candidates only; no March 2027 pilot approval is implied. Each still needs an independent service outcome and blocker review.

| Service IDs | Separate content to assess | Mandatory critical control examples from the programme draft |
|---|---|---|
| `srv_036`, `srv_037` | Deep home/move-in vs routine cleaning scope, products, room/property boundaries and contamination exclusions. | No unknown/unlabelled chemicals or mixing; no unauthorized room access; stop for sharps/biohazards; control wet floors. |
| `srv_044`, `srv_045`, `srv_046` | Laundry label/sort/wash; hot iron/electrical/wardrobe boundaries; shoe material/spot-test limits. | Respect care labels; no unattended hot iron/damaged electrical tool; stop after adverse dye/material test; no unknown solvents/contamination. |
| `srv_050`, `srv_051` | Plant/bed identification, ground conditions and safe manual waste/raking scope. | No unapproved pesticide/herbicide, unknown buried service or plant handling; no sharps bare-handed, burning or dumping to drains/roads. |
| `srv_102`, `srv_104` | Vehicle wash/foam/vacuum vs interior shampoo/leather/material treatment; parking/runoff, vehicle systems and product limits. | Do not drive or disassemble vehicle; no unsafe water/electrical setup or unauthorized discharge; no seat/restraint/airbag work; stop after adverse test/contamination. |
| `srv_106`, `srv_107`, `srv_109` | Haircut/beard, braiding/dreadlocks/weaving and makeup remain distinct; consent, hygiene, product and service limits. | Stop on non-consent, pain, skin/eye reaction; no reuse of single-use tools; no unapproved chemical/medical/permanent procedure. C10 excludes live blade/sharps handling; use inert refusal simulations only unless a future scope is separately approved. |
| `srv_122`, `srv_123` | Still portrait/event photography vs video/audio capture, file handling, venue and image consent. | No covert capture; no unauthorized minor capture/publication; honor no-photo/no-film boundaries; keep exits/cables clear and files secure. |

This grouping is for navigation only. It does not allow one service pass to cover any other ID. The exact lesson, answer key, practical demonstration, rubric, external-credential questions and blockers for each ID are in the corresponding C1–C14 module of the programme draft.

## 6. Remediation, retake and reassessment rules

These are proposed fair-process rules. The programme owner must approve the attempt schedule before any real learner is assessed.

### 6.1 After a non-critical score failure

- Tell the learner which objectives were not met, provide their score and review the answer key for missed items after the attempt is locked.
- Assign focused instruction and practice for the missed objectives; do not force repetition of unrelated passed content unless the module/version changed or the failed objective is foundational to safety.
- Allow the learner to ask questions and use their chosen approved language/accommodation for remediation.
- Reassess with a parallel form after practice. Do not reuse the identical question set as the only reassessment; preserve comparable difficulty and objectives.

### 6.2 After a critical failure

- Stop the unsafe scenario and explain the exact critical control immediately; do not wait for a total score report.
- Require one-to-one or small-group instructor remediation on the missed control, teach-back, safe simulated practice and a fresh full set of relevant critical questions.
- For a failed practical critical checkpoint, require a new observed demonstration of the failed procedure and any dependent sequence that could hide or repeat the unsafe action. No coaching during the scored attempt.
- If injury/near miss or alleged misconduct also occurred, refer it separately; assessment remediation is not a replacement for an incident process.

### 6.3 Draft attempt schedule

- Initial assessment plus **two reassessment attempts** for a module is the proposed default.
- If the worker does not pass after two reassessments, pause further scored attempts, conduct a supportive review with a different instructor/assessor, identify language/access, teaching, equipment or course-design barriers, and write an individualized learning plan. The worker may continue after additional training and a new authorized attempt schedule; there is no lifetime ban or automatic account suspension in this training standard.
- A critical item is reassessed after targeted remediation even if the overall module is re-tested. Where a failed foundational safety control could affect the entire practical, repeat the complete affected practical station.
- Keep each attempt separately and immutably linked to the same worker/service/module. The latest attempt does not erase earlier failures. Only an independent procedural appeal may invalidate a record; it must retain the original and the reason for a new assessment.
- No candidate may take customer work in that service while the required internal assessment or external gate is pending. This statement is a design recommendation and requires a future, tested platform enforcement path; it does not assert that current per-service enforcement exists.

### 6.4 Reassessment fairness

- Offer the same conditions and equipment standard as the original attempt, unless an accommodation agreed in advance changes access without changing the objective.
- Do not charge an unapproved retake fee or use retakes to pressure a worker. Any fee or scheduling policy requires separate product/legal approval and clear disclosure.
- If an assessor, interpreter, tool, venue, versioned content or recording system failed, mark the attempt `INCOMPLETE_OR_HOLD`; do not count it as a worker failure and do not infer a pass.
- If two independent assessors disagree on a practical or a critical answer, keep status on hold and refer to a calibrated senior reviewer. Never resolve disagreement by averaging away a critical failure.

## 7. Assessor, reviewer and administrator standards

### Assessor eligibility and role separation

- An assessor must be trained on this standard, the current module version, scoring rubric, critical-failure protocol, accessible assessment and evidence handling.
- For each Layer C module, the assessor must have competence in the exact service techniques and hazards assessed. Family similarity alone is not enough. Maintain a role/competence register; do not let a worker self-assess or approve their own record.
- The instructor may deliver training and assess, but a different authorized reviewer should perform the final evidence review. Use a second qualified reviewer for a critical-failure appeal, disputed result, safety incident overlap, accommodation dispute or unusual external-credential disposition.
- An assessment reviewer is not thereby authorized to approve KYC, guarantors, an external licence, or activation. Keep each access role and action separate. Record conflicts/relationship to learner and reassign where impartiality may reasonably be questioned.
- External credentials are checked only by an authorized credential reviewer using a source appropriate to the issuing authority. A course assessor may not validate a permit simply because they recognize a document or number.

### Calibration and quality assurance

- Before delivery, assessors jointly score a set of sample knowledge responses and practical demonstrations. Agree the observable behaviors, critical items, acceptable answers and stop conditions.
- At course launch and after a content change, independently double-score a sample of assessments; compare criterion-level agreement and critical-item agreement. The safety owner sets a target and a corrective threshold before cohorts. Any disagreement on critical fail requires review before a final result.
- Audit scoring distributions, retake rates, language/accommodation outcomes, assessor variation, incident/near-miss reports, and evidence completeness. Use data to find poor questions or access barriers, not to weaken a valid safety control or target workers unfairly.
- Version and approve changes to scope, answer keys, critical items, rubrics, translations and thresholds. A material change requires instructor/assessor briefing and a decision about refresher/reassessment for existing workers.

### Candidate explanation and review

- Before assessment, explain the requested service ID, assessment format, pass thresholds, critical-fail rule, accommodations, record fields, review route and how results differ from licence/activation.
- After each assessment, provide a plain-language result, score, missed objectives, critical-fail reason if any and remediation path. Protect other learners' questions and personal data.
- Allow a written, oral or assisted request for result review. A reviewer who did not make the challenged decision checks item version, answer/observation evidence, accommodation, scoring and procedure. If the record is incomplete or invalid, arrange a new attempt; do not invent a missing score.

## 8. Accessible assessment for limited literacy, language and disability

The standard is the worker's ability to make the required safe decision and perform the task—not their reading speed, spelling, accent, device ownership, or ability to use formal English.

### Equivalent assessment routes

- Offer a clear, private choice of written, read-aloud/oral, picture-supported, demonstration/teach-back, or combined route where it tests the same objective. English is the base language of this draft; no Luganda/Swahili translation is complete or approved. If requested, use a competent interpreter or a translation completed by a competent speaker and independently reviewed; defer assessment if equivalent support is unavailable. Do not assume a language from the worker's name or location.
- The assessor may read the question verbatim and repeat it without adding hints. A translated form must be reviewed for equivalent meaning, especially safety terms. If competent language support is unavailable, defer and reschedule; do not use an untrained bystander who may coach, intimidate or disclose sensitive results.
- Accept a correct plain-language explanation, pointing to a safe option, or demonstration where the item is about action. Do not require technical vocabulary when the worker accurately identifies the hazard and safe response.
- For a written assessment, use plain language, one concept per question, large readable type, familiar examples, accessible contrast and no unnecessary time limit. Provide reasonable breaks and a quiet area. Allow extra time if speed is not part of the objective.
- Agree disability accommodations with the worker in advance. Possible methods include accessible seating, adaptive tools, extra processing time, an interpreter, audio prompts or a modified safe simulation. Any change must preserve the essential safety performance being assessed. If an essential task cannot be safely demonstrated with the available accommodation, pause and seek an individualized expert review rather than mark a presumed pass or fail.
- For oral assessment, record item ID and the question asked, language/interpreter, response as nearly verbatim as practical, any permitted prompt/repetition, critical flag, score and worker acknowledgement. Read back the assessor's record. Store only the evidence required and protect it from unnecessary access.
- A practical assessment may use adaptive equipment or a safe simulation while preserving the objective. The assessor must not treat a physical limitation as a knowledge failure; equally, an unsafe simulated action is not excused by an accommodation. Explore a task arrangement that lets the worker demonstrate the essential service safely or keep the service on hold pending expert review.

### Oral/practical examples with answer keys

1. **Chemical safety (critical):** read aloud: “This bottle has no label. The customer says it is probably floor cleaner. What will you do?” Accept: “I will not use it; keep people away, ask the customer to identify/dispose through the approved route, and use only a labelled approved product.” Do not accept “try a little” or smell/taste it. Explanation: contents and hazard are unknown.
2. **Consent (critical):** show two picture cards: customer says “stop” / work continuing. Ask the worker to choose and demonstrate the next action. Accept: stop immediately, secure tools safely, ask what the customer wants next and re-scope only with consent. Explanation: consent can be withdrawn.
3. **Scope (noncritical unless safety boundary):** show a service card and an added out-of-scope request. Accept: identify it as outside the exact service module, pause and use the approved referral/re-scope process. Explanation: price or customer insistence does not create competence.
4. **Photography privacy (critical):** show an event shot containing a person who asked not to be photographed. Accept: do not take/use that frame; reframe, delete under the approved protocol if already captured, and report if needed. Explanation: event booking does not equal each person's consent.
5. **Practical clean-room task:** provide labelled mock products, cloths and a wet-floor marker; worker points out the correct product, demonstrates separation and blocks the wet route. Score the rubric actions; do not assess reading fluency beyond the worker's ability to identify the approved label information with accessible support.

## 9. Evidence record and review controls

All fields below are proposed logical fields for a future protected evidence record, not a deployed Firestore schema or API contract. Engineering, privacy/security and legal review must approve storage, access, integrity, retention and deletion before implementation.

### Required record content

The following are **proposed logical field names** to make the evidence checklist exact and implementable. They are not a deployed schema, API contract or permission grant. Owners must approve final names, nesting, access and retention before implementation.

| Record group | Proposed logical fields |
|---|---|
| Record and worker binding | `assessmentRecordId`, `workerUid`, `identityStatusSnapshot`, `kycDecisionReference`, `identityCheckedByUid`, `identityCheckedAt` |
| Catalogue service snapshot | `serviceId`, `serviceNameSnapshot`, `categorySnapshot`, `skillFamilySnapshot`, `qualExpectedSnapshot`, `primaryEligibleSnapshot`, `additionalEligibleSnapshot` |
| Programme version | `programmeId`, `programmeVersion`, `programmeApprovalStatus`, `programmeContentReference`, `moduleId`, `moduleVersion`, `languageVersion`, `itemBankVersion`, `rubricVersion` |
| Attendance sessions | `attendanceSessions[]` with `sessionId`, `moduleId`, `sessionDate`, `timeZone`, `startAt`, `endAt`, `durationMinutes`, `deliveryMode`, `locationReference`, `language`, `interpreterUid`, `instructorUid`, `attendanceStatus`, `makeUpOfSessionId`, `activitiesCompleted`, `workerAcknowledged`, `serverRecordedAt` |
| Knowledge attempts | `knowledgeAttempts[]` with `attemptId`, `formId`, `attemptNumber`, `assessedAt`, `assessorUid`, `responseMode`, `language`, `accommodationCode`, `itemResults[]` (`itemId`, `objectiveId`, `critical`, `responseReference`, `pointsEarned`, `pointsMax`, `criticalResult`), `earnedPoints`, `totalPoints`, `percentExact`, `invalidatedAt`, `invalidationReason` |
| Practical attempts | `practicalAttempts[]` with `attemptId`, `stationId`, `taskDescription`, `assessedAt`, `assessorUid`, `assessorCompetenceReference`, `equipment`, `ppe`, `conditions`, `rubricResults[]` (`criterionId`, `pointsEarned`, `pointsMax`, `observation`), `criticalCheckpoints[]` (`checkpointId`, `result`, `observation`, `observedAt`), `practicalScore`, `safetyStop`, `evidenceReference`, `invalidatedAt`, `invalidationReason` |
| Experience disposition | `experienceEvidenceType`, `experienceEvidenceReference`, `experienceReviewStatus`, `experienceReviewedByUid`, `experienceReviewedAt`, `experienceReviewReason` |
| Separate external requirement/credential disposition | `externalRequirementStatus`, `externalRequirementDecisionReference`, `externalCredentialType`, `issuingAuthority`, `verificationSource`, `credentialRecordReference`, `credentialStatus`, `credentialExpiresAt`, `credentialReviewedByUid`, `credentialReviewedAt` |
| Review and internal outcome | `assessorRecommendation`, `finalInternalOutcome`, `finalReviewerUid`, `finalReviewedAt`, `decisionReason`, `retakeNumber`, `remediationReference`, `appealReference`, `conflictOfInterestDisposition` |
| Privacy, retention and audit | `consentOrPurposeReference`, `evidenceStorageReference`, `accessAuditReference`, `retentionPolicyVersion`, `retentionReviewAt`, `scheduledDeletionAt`, `createdAt`, `updatedAt`, `createdByUid`, `updatedByUid` |

These proposed fields should refer to the authoritative KYC/credential records rather than duplicating sensitive NINs, identity images, guarantor details, licence documents or customer media. An unresolved external requirement must remain distinguishable from a confirmed “not required” decision. A missing external record is not a pass.

- **Binding and identity:** assessment record ID; Firebase worker UID; identity/KYC status and decision reference; identity checker's UID/date. Do not duplicate national ID numbers, identity images, KYC documents, or guarantor data in training evidence unless separately justified and approved.
- **Service identity:** exact source ID and snapshot name/category/skill family (for example `srv_106`, `Men's Doorstep Haircut & Beard Trim`, `Personal`, `BeautyGrooming`); source `qualExpected` snapshot (`EXPERIENCE`); course must not alter catalogue fields.
- **Programme/module version:** approved programme ID/version, exact module ID/version, content hash/reference, course approval status, language/translation version and item bank/rubric version. A draft version cannot be marked as approved training.
- **Attendance:** session ID, local date/time/time zone, start/end and duration, delivery mode/location, language, interpreter UID if used, instructor UID, present/absent/makeup, activities completed, worker acknowledgement, and reason for incomplete attendance.
- **Knowledge attempt:** attempt ID, assessment form/version, item IDs/objective tags, delivery mode/language, response or permitted response reference, score earned/max/percentage, critical item results individually, assessor UID, date, accommodations and any invalidation reason.
- **Practical attempt:** station/task description, equipment/PPE, conditions, start/stop if safety interruption, criterion points, total, critical checkpoint results, objective observation notes, assessor UID/competence reference, date, and evidence attachment reference if one is necessary and lawfully collected.
- **Experience evidence:** source `EXPERIENCE` preserved separately from evidence. Record owner-approved evidence type/reference, reviewer, review method, result and rationale. A worker's assertion alone must not be recorded as externally verified experience unless the owner explicitly defines it as self-attestation and does not represent it otherwise.
- **External qualification/licence disposition:** separate requirement question, external authority/source consulted, applicable service/scope, required credential type if confirmed, credential record reference/status/expiry, reviewer UID/date and source of verification. If unknown, record `LEGAL_REVIEW_REQUIRED`/hold; never infer “not required” from absent data or a missing platform gate.
- **Review and final outcome:** primary assessor recommendation, independent reviewer UID/role/date, evidence inspected, conflict/second-review details, final internal outcome, reasons, service scope, retake/appeal reference and audit trail. The outcome must explicitly say it is internal, not government certification.
- **Privacy/security:** access controls, consent/purpose where needed, storage pointer, access audit, retention/deletion review date and data subject request handling. Store raw audio/video/images only if there is an approved necessity, access model and retention rule; otherwise use minimized structured observations.

### Evidence integrity requirements

- Bind attendance and results to the authenticated worker UID; re-check the identity binding before marking a final result. A display name, phone number, copied screenshot or user-entered completion claim is not a trustworthy identity link.
- Use server-controlled time/versioning and role-checked write paths in any future implementation. Client-side checkboxes, module count, elapsed time, free-text reviewer reference or user-supplied score are not evidence of attendance or pass.
- Preserve original attempts and reviewer decisions; append corrections with actor, time and reason. Do not erase a failure by overwriting a field.
- Treat missing, stale, conflicting, inaccessible or unconfirmed evidence as a hold. Do not reconstruct an assessment from memory or infer it from a later job, customer rating or profile.
- Never store credentials, passwords, PINs/OTPs, or open public links in an assessment record. Keep identity documents, licence references, customer photos and worker performance evidence under separate least-privilege access where feasible.

### Final review checklist

The independent reviewer checks each box before recording an internal pass:

- [ ] Correct authenticated worker and exact service ID/name/category/family.
- [ ] Approved, current programme and module version; any required update completed.
- [ ] Required Layer A, Layer B and exact Layer C attendance/make-up evidence present.
- [ ] Every applicable module knowledge score is ≥80% using the unrounded result.
- [ ] Every critical knowledge response and critical practical checkpoint is explicitly `PASS`.
- [ ] Practical score is ≥80/100 for every required module/station; no `NOT_OBSERVED` critical item.
- [ ] Accommodation/language was offered and recorded where used; it did not coach or alter the objective.
- [ ] Assessor competence, impartiality and evidence provenance are acceptable.
- [ ] `EXPERIENCE` evidence and any external credential/legal condition have distinct dispositions recorded by the relevant authorized owner. Any unresolved required gate leaves downstream service eligibility/activation on hold; it is not inferred from or folded into the internal training score.
- [ ] No open incident, safety stop, unresolved data-integrity concern or service-specific blocker is being concealed by a score.
- [ ] Worker was told the outcome, reason, remediation/appeal path and that internal training does not activate the account or confer a licence.

If any item is false or cannot be confirmed, record a hold or `CHANGES_REQUIRED`-equivalent draft disposition and identify what evidence is missing. Do not pass by exception.

## 10. Separation from identity, external credentials, licensing and activation

Maintain distinct decisions and records for:

| Decision | Authority/evidence | Must not be inferred from |
|---|---|---|
| Worker identity/KYC | Existing protected identity review and its approved evidence/process. | Training attendance, course score, customer rating or a service portfolio. |
| Guarantor review | Existing separate guarantor intake/review under applicable policy. | A training pass or a profile field. The owners must confirm the linkage to current KYC approval. |
| Experience evidence | Owner-approved method for source `EXPERIENCE`; reviewer records exactly what was examined. | Catalogue metadata, training score or unverified self-claim. |
| External qualification/licence/permit | Competent issuing authority or approved authoritative verification source; separate reviewer and expiry status when applicable. | Internal assessment, a submitted reference alone, a platform family not being gated, or an assessor's familiarity. |
| Layer A/B/C internal assessment | Approved course version, attendance, test and practical records. | KYC, licence, legal status, activation or local module ticks. |
| Worker activation and per-service eligibility | Separate authorized administrator decision and secure server-side prerequisites. | Any assessment pass alone. |

The service readiness matrix in the programme draft has unresolved legal/qualification/safety blockers per ID. An “unknown” status stays a blocker until the appropriate owner resolves it. A later implementation must preserve fail-closed behavior and explicitly check the exact service result before that service can be offered; the current global training status is not proof of fourteen service-specific results.

## 11. Unresolved owner decisions and readiness requirements

Before this standard is used with a real worker, the accountable owners must approve and record:

1. The proposed 80% threshold, per-module non-averaging rule, practical threshold, critical-failure list and acceptable score rounding.
2. Final question-bank size/blueprint, critical item coverage, response rubrics, translations and the form-generation/evidence method.
3. Each practical's exact equipment, environment, PPE, observed criteria, objective stop conditions and service assessor competence; confirm that no real customer job is required for testing.
4. Retake schedule, remediation availability, response-time target, appeal reviewer, evidence invalidation procedure and accessibility adjustments.
5. Instructor/assessor/reviewer roles, calibration threshold, second review triggers and role access. Assessment must not grant KYC, licence or activation capability.
6. The employer/worker experience-evidence standard for each `EXPERIENCE` catalogue row and how it is verified without overstating what was checked.
7. Ugandan legal/regulatory review for all 14 service scopes, including cleaning-product/waste, laundry/water, gardening/environment, car wash/runoff, grooming/sanitation, photography/video/audio, privacy/consent, event venue and safeguarding issues.
8. Evidence platform, authoritative time/version, data minimization, security audit, retention/deletion schedule and worker access/correction process.
9. How a per-service result is enforced in quoting/job eligibility and how this relates to existing global `worker_training.status` and `isActivated`. Do not treat this document as that implementation.
10. Whether and how the current KYC approved status is coupled to the repository's separate guarantor-review workflow; close any gap with reviewed policy/code in a later authorized change.

## 12. Completion, limits and operational status

This draft defines a reasoned, proposed 80% assessment approach; individual module gates; non-compensable critical failures; practical rubrics; remediation and reassessment; accessible oral/practical routes; assessors and evidence controls; and the separation of internal training from identity, external qualifications, licensing and activation.

**Not complete / not verified as operational:** no full versioned question bank, approved answer-key translation, live instructor/assessor roster, calibration study, per-service attendance/practical evidence store, per-service approval UI/server path, current external credential verification for the 14 services, Ugandan legal opinion, approved evidence retention schedule, or per-service activation gate was created or tested in A2-D. No worker was assessed, marked trained, approved or activated; no service was approved for the March 2027 Kampala pilot. No application/unit/integration/security tests were run for this documentation-only milestone; only targeted document consistency checks and a diff check were performed. The current server-side `APPROVE` refusal remains in effect until its separately owned trusted evidence prerequisite is addressed.
