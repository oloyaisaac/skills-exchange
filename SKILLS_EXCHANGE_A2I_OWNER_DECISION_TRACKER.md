# Skills Exchange A2-I — Owner Decision Tracker

**Prepared:** 2026-11-24<br>
**Status:** for an accountable-owner decision session and competent professional review. **All seven decisions remain OPEN. This is not an approval, adopted policy, legal opinion, qualification, authority to train, pilot selection, worker result, service eligibility, activation, or engineering authorization.**<br>
**Purpose:** turn the A2-F/A2-G/A2-H packages and the current training/assessment drafts into seven grouped decisions, with one concise worksheet at `SKILLS_EXCHANGE_A2I_OWNER_DECISION_WORKSHEET.md`.

> **Decision-control rule.** A recommendation in this tracker is not a decision. No choice is treated as approved until the accountable owner explicitly confirms the exact wording and scope. Professional findings must be recorded separately, with reviewer competence, source, date, scope and limitations. Unknown or unconfirmed items remain on hold.

## 1. Scope, evidence labels and fixed boundaries

### Fixed for this preparation task

- Preserve all **14** exact services as separate training-design candidates. Do not remove, merge, rename, rank for launch, or infer one service from another. A future pilot choice is a separate per-service decision; no service is selected or approved here.
- The proposed **8 Layer A / 10 Layer B / 14 independent Layer C** module counts are a baseline for further review—not an approved curriculum. The 14 C modules remain distinct; the A+B path is common and a worker takes only the exact C service(s) sought.
- Training preparation is not authority to deliver training, create training records, pass or approve a worker, approve a service, quote for a service, activate a worker, change application behavior, or deploy.
- Preserve the current fail-closed training approval path. Do not alter app source, Firebase rules, KYC, guarantor, activation, catalogue, `prd.json`, or existing worktree changes as part of this decision task.
- Do not trade away safety, fair assessment, privacy, or legal review to meet a cost or date target.

### How to read claims in this tracker

- **Working-tree fact:** behavior or value observed in the current checkout. The checkout is dirty; this is not a comparison with a deployed release.
- **Draft proposal:** a proposal in the programme, assessment, checkpoint, or A2-F/A2-G/A2-H package. It is not approved.
- **Owner choice:** a business, funding, curriculum, policy, operating-model, or scope decision for the accountable owner.
- **Professional review:** a technical, assessment, safety, legal, privacy, language, or other competence-dependent disposition. Business preference cannot substitute for it.
- **Wait / hold:** a downstream decision that must remain open until its required evidence or reviews exist.

### Planning constraints and feasibility

| Constraint / target | Planning finding |
|---|---|
| Essential implementation target: **about 22 February 2027** | About 90 days from this preparation date. “Essential implementation” needs an explicit scope: evidence capture only, exact-service gating, administration tools, or all of these. A narrowly scoped engineering design/build could be attempted if decisions, funding and reviews are available promptly; this tracker cannot confirm that they are. |
| Kampala pilot target: **22 March 2027** | Only 28 days after the implementation target. It is not an automatic launch date. The pilot must have a separate, evidence-based go/no-go for each exact service after all course, legal, safety, assessor, language, evidence and enforcement gates close. |
| One initial administrator | Treat this as coordination capacity, not a substitute for a competent A/B facilitator, separate practical assessment, exact-service C instructors/assessors, safety lead, independent reviewer, interpreter, privacy/security or legal expertise. Roles may be combined only when competence, capacity and impartiality are demonstrated; no self-approval. |
| Operating budget: **UGX 50,000–60,000/month** | This is the current whole platform operating-budget context, not a training appropriation. The illustrative delivery totals below exceed it substantially and exclude several required one-time reviews and engineering costs. Separate approved funding and actual quotes would be needed. |

**Feasibility judgement:** on the present assumptions, a full, safe training/assessment/evidence programme and a March pilot are **not realistic as committed dates from routine operating cash and one administrator alone**. The targets could remain planning goals only if the scope of “essential implementation” is defined, the owner promptly secures separate funding and competent people, and all required evidence/reviews are completed in time. Even a one-service pilot needs its own qualified reviewer and operating controls. If a safety, language, privacy, legal, assessor, or funding gate is open, defer that activity or date; do not weaken the gate to preserve the calendar.

#### Transparent planning arithmetic — estimates, not quotes or funding approval

| Illustrative scope | Draft estimate | Comparison with entire UGX 50k–60k monthly context | Important limit |
|---|---:|---:|---|
| One learner, A+B only | **UGX 2,117,500 (~2.12m)** | About **35–42 months** | No Layer C; does not clear any service. Includes planned facilitator, assessor, administration, venue, transport, inert kit and contingency. |
| One learner, A+B + one typical C | **~UGX 3.09m** | About **52–62 months** | One 150-minute example C; not a quote; professional reviews and several setup costs excluded. |
| Six learners, A+B + the **same one** typical C | **UGX 7,557,000 (~7.56m)**; ~UGX 1.26m/learner | About **126–151 months** total | About 47.5 room-hours and 30 individually observed practical assessor-hours. Mixed C services need distinct assessors/stations and separate costing. |
| Same six-person/same-C plan with full interpretation sensitivity | **~UGX 10.17m** | About **170–203 months** total | Interpretation arithmetic only; actual languages, hours, supplier and rates are unknown. |
| Expanded six-person/same-C scenario | **~UGX 29.6–29.73m** | About **493–595 months** total | Planning envelope, not a quote or funded plan. |
| Full-library translation and independent QA | **UGX 8–25m per target language (rough, unquoted)** | Additional to cohort totals | Question bank is not complete; final word count and supplier quotes are not available. |

The scenarios are not a cost for all 14 services. Professional legal, technical, safety, privacy, assessment-validation and engineering work; actual equipment, taxes, retakes and service-specific operating controls are also outside the totals. Cost reduction must not remove safe practice, competent review or equivalent language comprehension.

### Repository facts relevant to the decisions

| Area | Observed current-working-tree fact | Decision consequence |
|---|---|---|
| Curriculum and app study notes | Draft programme: A = 8 modules / 420 min; B = 10 / 480 min; A+B = 15 contact hours; C = 14 separate modules, 75–210 min each / 1,800 min across the library. Android local study notes total 100 minutes and UI copy says “2–3 Day Rule Training”; these are not equivalent to the proposed course or trusted attendance. | Do not treat a local tick, 100-minute note set, or calendar-day label as this curriculum or course evidence. An older six-module source/version remains unresolved; do not silently reconstruct or merge it. |
| Assessment/checkpoints | The drafts print 78 question prompts, 75 marked critical. The checkpoint register lists 122 IDs (15 A, 31 B, 76 C); 47 are non-question candidate obligations. A2-G reports one-to-one mapping for the 75 marked-critical prompt pairs. | Counts and mapping are desk-review facts only—not validated coverage, safety, rubrics, cut scores, stations, assessors, or legal scope. |
| Service catalogue | All 14 exact rows carry `qualExpected = EXPERIENCE` in `ServiceTaxonomy.kt`. This is catalogue metadata, not evidence of work history, a qualification, verified skill or permission to provide the service. | Owner must define a separate, fair evidence policy for each worker–service pair. No training practical or result from a neighbouring service substitutes. |
| Training, activation, quote path | `reviewWorkerTraining` refuses `APPROVE` until trusted course/attendance evidence is configured; client training writes are denied. Activation checks approved KYC and global `worker_training.status == COMPLETED`. The inspected quote path checks activation/KYC and the existing family-key licence gate, but no exact `srv_...` assessment/EXPERIENCE result. | Keep approval fail-closed. A future exact-service enforcement design is required; this task makes no source change or activation decision. |
| KYC and guarantors | Active KYC submission accepts `photos[]`, date of birth and adult affirmation; the inspected callable does not define ID front/back slots or the full policy-intent identity field set. Its photo path uses `users/{uid}/guarantors/`. The current guarantor flow captures guarantor/worker photos rather than an explicit National ID front/back contract, and the worker’s consent receipt does not independently authenticate each guarantor. | Reconcile product policy, active UI, callable, review projection, photo purpose, consent provenance and status dependency before relying on either approval. |
| Retention and deletion | Repository documents describe five-year KYC/guarantor, six-year consent and seven-year financial periods, while current deletion/sweep paths conflict with some of those statements; `reconciliation_reports` has a 400-day sweep despite declarative seven-year metadata. | No retention period is endorsed here. Obtain privacy/legal disposition and later reconcile policy, notices, code and tests. |

## 2. Seven grouped owner decisions

Every area below is **OPEN**. The recommendations are proposed next directions, not approved decisions.

### 1 — Curriculum scope, version and service-design pool

**Status:** OPEN · prior A2-F D01; A2-D programme §§1–2.<br>
**Owner choice:** Should the 8-A / 10-B / 14-C structure and draft contact-time estimates be used as the **baseline for further review only**, or should the owner direct revisions or defer the baseline decision?

- **Plain-English meaning:** choosing a review baseline lets reviewers work from one documented draft; it does not approve teaching it, set a final course duration, or approve any service. Preserve all 14 design candidates regardless of later pilot choices.
- **Recommendation (not approval):** retain 8 A / 10 B / 14 independent C as the review baseline; keep durations provisional; reconcile the unresolved earlier six-module version; state contact time separately from practical assessment, breaks, travel and retakes; do not equate the 100 local-note minutes or “2–3 Day” app text with the draft curriculum.
- **Alternatives / consequences:** (a) use the current architecture as a review baseline—least rework, but still needs validation; (b) revise the module map/durations now—may improve scope clarity, but needs source reconciliation and shifts the timeline; (c) defer the curriculum decision—avoids a premature baseline, but no delivery can be planned or approved.
- **Expertise limit:** the owner may set business outcomes, intended scope and change-control policy. Exact work boundaries, technical instructions, safety methods, legal/credential statements and safeguarding content need competent review.
- **Training-delivery impact:** A+B is 15 proposed contact hours; each requested C adds 75–210 minutes. No live delivery until a controlled, owner-approved version and reviewed instructor/station material exist.
- **Service-activation impact:** none. A curriculum baseline or later curriculum approval is not attendance, assessment, EXPERIENCE, legal clearance, per-service eligibility, pilot approval or worker activation.
- **Owner record (leave blank until confirmed):** choice / exact wording: `________________`; conditions / revisions: `________________`; owner and date: `________________`.

### 2 — Assessment rules, checkpoints and fair reassessment

**Status:** OPEN · prior A2-F D02–D05 and D09; assessment standard §§2–8; checkpoint register; A2-G §§3, 7–9.<br>
**Owner choice:** Commission professional validation of the test/checkpoint framework and set the intended result, threshold, remediation and appeal policy—or direct a different validation approach? No score should be used while this is unresolved.

- **Plain-English meaning:** decide how valid evidence of learning is gathered, what counts as a safe pass/fail, how missing observation is handled, and how a worker can remediate or challenge a flawed assessment.
- **Working draft—not validated:** 78 printed prompts (75 marked critical) are teaching seeds, not a bank. The 122 checkpoint count (15 A / 31 B / 76 C, including 47 candidate additional obligations) and the A2-G 75-pair mapping do not prove completeness or safety. The assessment draft’s 80% per-module knowledge and 80/100 practical thresholds are hypotheses. Its §2 treatment of an unobserved critical item conflicts with §6.4’s invalid-station hold rule.
- **Recommendation (not approval):** commission an assessment/measurement specialist, safety lead and exact-service reviewers to validate a versioned bank, complete A/B station map, all 122 rows, accessible equivalent forms and cut scores. Send the proposed distinction for review: `PASS` only on direct evidence in a valid opportunity; `FAIL` only after an unsafe/incorrect response in a valid opportunity; `NOT_OBSERVED` blocks a pass and triggers a valid new attempt, but is not itself learner fault. Preserve critical results as non-compensable. Treat the proposed initial attempt plus two reassessments, parallel forms and independent procedural appeal as proposals pending review.
- **Alternatives / consequences:** (a) validate 80/80 and the proposed result distinction as the starting hypothesis—efficient but still requires standard setting; (b) have the specialist recommend other criteria—more analysis/rework, more defensible if evidence supports it; (c) defer scored assessment—no official scores or passes in the meantime. Using the 78 printed prompts or averaging away a critical result is not a safe alternative.
- **Expertise limit:** owner sets the internal decision policy after advice; only a competent assessment/measurement and relevant safety/service specialist can validate item coverage, thresholds, reliability, station validity and equivalent assessment modes.
- **Training-delivery impact:** no scored/recorded outcome until approved item versions, keys, stations/props, assessor calibration, accessible language mode and appeal/remediation process are ready. Use dry/inert simulations only; a failed setup or unavailable interpreter means hold, not an invented learner result.
- **Service-activation impact:** a missing, failed, disputed or `NOT_OBSERVED` exact-service critical blocks that module’s pass. A high aggregate score, A/B pass or another C result cannot clear a service.
- **Owner record:** validation direction / result semantics / threshold disposition: `________________`; reviewers and evidence required: `________________`; owner and date: `________________`.

### 3 — Separate prior-work `EXPERIENCE` evidence for all 14 services

**Status:** OPEN · prior A2-F D06; A2-G §5; all source catalogue rows read as `EXPERIENCE`.<br>
**Owner choice:** Set one proportionate, fair evidence policy per exact service: acceptable evidence, informal alternatives, verification strength, recency, reviewer, privacy handling and the vocabulary for self-reported / reviewed / verified / unconfirmed claims.

- **Plain-English meaning:** decide what proves *past work in that exact service*, without mistaking the catalogue flag, a course test, a rating, or a worker’s uncorroborated statement for verified experience.
- **Recommendation (not approval):** allow informal/self-employed work to be evidenced without making a formal invoice, employer, tax record or certificate the only route. Prefer minimized, consented, service-relevant history and proportionate corroboration; distinguish self-reported from independently reviewed/verified; keep conflicting or unavailable evidence `UNCONFIRMED`/hold. Do not use the training practical, attendance, customer rating or another service’s result as prior work history.
- **Candidate evidence routes below are examples for review, not accepted evidence rules.** Do not collect ID documents or customer media by default. A service-competent evidence assessor and separate reviewer of identity binding, provenance, conflict and privacy are proposed for each row.

| Exact service (catalogue ID) | Illustrative prior-work evidence to evaluate | Main verification / privacy issue; reviewer expertise to establish |
|---|---|---|
| `srv_036` — Deep Home & Move-In Cleaning | Consent-cleared reference describing deep/move-in tasks and dates; redacted log. Informal route: structured work history plus corroborating household/estate references. | Distinguish deep clean from routine work; no home address, family images, valuables or location metadata. Deep-cleaning assessor + independent reviewer. |
| `srv_037` — Routine Domestic House Cleaning | Reference or redacted repeated-job checklist/log. Informal route: structured history and a consented client/community reference. | Protect household routines, keys, medication and private documents; disclose referee conflicts. Routine-cleaning assessor + independent reviewer. |
| `srv_044` — Hand Washing & Line Drying | Laundry reference or redacted record of sorting, care-label decisions and completed jobs; corroborated oral history. | Garments can expose identity, school/workplace, health or intimate details; not a training wash. Laundry/textile-care assessor + independent reviewer. |
| `srv_045` — Ironing & Wardrobe Organization | Reference or minimized prior-work sample for garment care/ironing and wardrobe tasks; informal work log. | Avoid labels, addresses, personal documents and wardrobe contents. A current mock demo tests present skill, not past experience. Textile/ironing assessor + independent reviewer. |
| `srv_046` — Shoe & Sneaker Deep Care Cleaning | Shop/client reference and authorized, cropped prior sample identifying material and task; offline review alternative. | Check provenance/material scope; avoid borrowed/edited images, GPS metadata, mold or hazardous-item photos. Footwear/material-care assessor + independent reviewer. |
| `srv_050` — Garden Bed Planting & Weed Control | Gardening reference or location-redacted log/sample of manual bed work; community/estate reference plus structured history. | Keep the evidence within manual planting/weeding; avoid property GPS, utility layouts, pesticides and unidentified plants. Manual-gardening assessor + independent reviewer. |
| `srv_051` — Compound Leaf Raking & Sweeping | Grounds/compound-cleanup reference or redacted manual-work log; informal estate/community reference. | No need to photograph waste; avoid addresses, sharps, drains or unknown debris. Grounds-cleaning assessor + independent reviewer. |
| `srv_102` — Mobile Car Foam Wash & Vacuum | Detailing-client/car-wash reference and redacted work log or lawfully cropped sample; no roadside proof requirement. | Confirm stationary-wash scope; remove plates, faces, home location and EXIF/GPS. Auto-detail assessor + independent reviewer. |
| `srv_104` — Car Interior Deep Shampoo & Leather Care | Reference or tightly cropped, authorized prior sample of interior-material work with task context. | Exclude VIN/plates, occupants, mail/screens, child restraints and safety-system details. Interior-detail assessor + independent reviewer. |
| `srv_106` — Men's Doorstep Haircut & Beard Trim | Adult client/salon reference or apprenticeship/work log; expressly consented, face-minimized prior sample. | Protect identity, health/skin details, age and home location; no minors or nonconsensual images. Barbering/grooming assessor + independent reviewer. |
| `srv_107` — Women's Braiding, Dreadlocks & Weaving | Adult client/salon reference or offline, permission-cleared prior-work portfolio; structured informal history. | Hair images are identifying and may reveal health/culture/religion; public posting is not consent. Braiding/weaving assessor + independent reviewer. |
| `srv_109` — Bridal & Event Makeup Application | Consented adult-client/event reference or portfolio with subject/client and any required venue-purpose permission; informal event log. | High image/identity sensitivity; no diagnosis, child images, assumed portfolio rights or unnecessary retention. Makeup assessor + independent privacy/rights reviewer. |
| `srv_122` — Event Photography & Portrait Shoots | Client/organizer reference plus rights-cleared still-photo sample; private/offline, limited portfolio review alternative. | Verify role and permissions; subjects, children, venues and GPS metadata are sensitive. Still-photography assessor + privacy/rights reviewer. |
| `srv_123` — Event Videography & Highlight Reel | Rights-cleared video/audio sample and client/organizer reference; if audio rights are unclear, a non-audio log/reference alternative. | Raw audio may capture bystanders, children or private speech; no default upload of raw media. Video/audio assessor + privacy/rights reviewer. |

- **Alternatives / consequences:** (a) self-attestation only—least burden but weakly verified; must not be called “verified experience”; (b) references/work samples—more corroboration but more privacy and reviewer effort; (c) structured work history plus proportionate alternatives/corroboration—recommended for fairness, but requires service-specific reviewer training and clear hold rules. Owner may set different evidence strength by service after competent review; no cross-service pooling.
- **Expertise limit:** owner sets the business evidence policy; exact-service reviewers judge relevance; privacy/data-protection and legal reviewers advise on reference contact, media, lawful purpose, retention and worker/third-party rights.
- **Training-delivery impact:** EXPERIENCE review is separate from course delivery and can add staff, scheduling and evidence-handling time. A course practical can demonstrate current performance only; it cannot fill a missing history record.
- **Service-activation impact:** unresolved EXPERIENCE evidence holds that worker’s exact service only. It does not remove the service from the design pool or authorize another service.
- **Owner record:** global minimum / allowed alternatives / service exceptions / recency / vocabulary: `________________`; accountable owner and reviewer: `________________`; date: `________________`.

### 4 — KYC, guarantors, consent and prerequisite relationship

**Status:** OPEN · prior A2-F D15; A2-G §6; current product requirements and active source paths reviewed read-only.<br>
**Owner choice:** Reconcile the identity evidence contract and decide at which gate the required two-guarantor approval must be explicit—KYC approval, worker activation, or both—without treating one status as proof of another.

- **Plain-English meaning:** decide exactly what identity and guarantor evidence is required, who verifies it, how third-party consent is established, and what must be true before training review or activation. The same person’s KYC approval must not silently stand in for missing guarantor evidence.
- **Working-tree facts / mismatches:** the active `submitWorkerKyc` callable accepts a photo-path array, date of birth and adult affirmation; it does not enforce front/back slots or accept the full product-policy field set. The active Android capture submits selected photo(s) under `users/{uid}/guarantors/`, while policy/privacy documents describe worker identity paths separately under `/kyc/`. The current guarantor UI/backend photo purposes are portraits/worker-with-guarantor/group, not an explicit mapping to each guarantor’s National ID front/back. Intake checks two candidates, several anti-reuse and consent conditions, but non-empty paths do not prove image purpose/content/object availability. The versioned consent receipt records the worker’s confirmation; the inspected flow does not authenticate each guarantor separately. The reviewer records a NIN outcome; the inspected code does not automatically consult an issuing authority. Activation checks approved KYC plus global training—not a distinct guarantor review or exact-service record.
- **Recommendation (not approval):** first agree a versioned data/review contract matching policy, active UI, server validation, admin projection, photo purpose, object validation, consent provenance, access and retention. Keep worker identity and third-party guarantor evidence semantically separate. If the owner’s adopted policy requires two approved guarantors, require that exact server-owned approved state at the selected downstream gate; missing/unconfirmed state remains blocked. Do not change the current controls in this decision task.
- **Alternatives / consequences:** (a) maintain separate KYC and guarantor review, with an explicit approved dependency at activation if policy requires—clear audit boundary, needs later code/test work; (b) define a composite identity decision only after the verification owner proves the required fields and guarantor checks are actually included—could simplify operations, but current source does not establish it; (c) defer dependency and hold any affected approval/activation—safest until policy and review evidence are reconciled, but delays onboarding. Treating a KYC `APPROVED` value as automatic guarantor proof is not supported by the inspected path.
- **Expertise limit:** product owner selects policy; competent identity/verification operations define the actual review procedure; Ugandan legal/privacy reviewers address identity, third-party consent, retention and data rights. No legal conclusion or NIN issuer verification is supplied here.
- **Training-delivery impact:** future course attendance must bind to an authenticated worker and approved identity prerequisite; unresolved identity/guarantor policy cannot be papered over with a training outcome. This task creates no identity or training evidence.
- **Service-activation impact:** KYC, guarantor, global training, EXPERIENCE, external credentials and service eligibility remain distinct. If a prerequisite is required but unconfirmed, account or exact-service activation remains on hold under the later approved policy.
- **Owner record:** required fields/photo purpose/consent evidence: `________________`; KYC/guarantor dependency and exact gate: `________________`; owner, verification/privacy reviewers and date: `________________`.

### 5 — Delivery model, staffing, languages, funding and schedule realism

**Status:** OPEN · prior A2-F D07–D10 and D12; A2-F/A2-G costing; targets supplied for this session.<br>
**Owner choice:** Choose the safe delivery model, administrative role, supported-language approach, cohort capacity and separate training funding plan; decide whether the February/March targets remain planning goals or should be re-baselined.

- **Plain-English meaning:** decide who coordinates and who is qualified to teach, assess, interpret and independently review; how workers can demonstrate equivalent comprehension; and where money beyond ordinary platform operations will come from.
- **Recommendation (not approval):** treat the one administrator as coordinator (and facilitator only within demonstrated authorization); secure qualified A/B facilitation and practical assessors, exact-service C instructors/assessors, safety and independent review as needed. Select priority languages only after a needs check. Use competent interpretation and/or professionally translated, independently reviewed material; defer a scored session if equivalent comprehension is unavailable. Obtain payroll/supplier quotes and a separate training budget before committing to dates.
- **Language alternatives / consequences:** (a) English-led only when each learner can demonstrate the required comprehension—lower cost, but must not assume fluency or exclude without a fair alternative; (b) competent interpreter per supported session—flexible but adds staff cost, duration and privacy controls; (c) professionally translated and independently reviewed course/forms, with interpreter for individual needs—better repeatability but major one-time cost and version management; (d) defer a language/session if equivalent meaning cannot be assured—delays delivery but protects safety and fairness. No option permits an untrained interpreter to coach or handle sensitive evidence without controls.
- **Staffing alternatives / consequences:** (a) one admin coordinates while competent external roles are contracted—fits a small initial office but requires separate funding and availability; (b) combine roles only after documented competence, capacity and impartiality—may reduce cost but must not permit self-approval or unsafe overload; (c) defer services or cohort when qualified staff are unavailable—slower, but preferable to substitution by an unqualified generalist. A family-level assessor cannot replace a service-specific C assessor.
- **Budget check:** use the planning table in §1. Even the UGX 2.12m A+B-only estimate is 35–42 months of the entire current monthly operating budget and clears **no service**. Six people taking one shared C is ~UGX 7.56m before excluded one-time reviews; a translated/fully interpreted plan can be higher. These are estimates, not quotes or an approved fee/funding source.
- **Expertise limit:** owner chooses language priorities, cohort size, budget and internal staffing policy. Training, assessment, safety, accessibility, translation and service-specific competence must be verified by qualified reviewers; professional review and safe controls are not optional savings.
- **Training-delivery impact:** A+B contact is 15 hours plus individual observed A/B practicals; each C adds its own time and individualized assessment. A six-person, same-C planning example uses ~47.5 room-hours and ~30 assessor-hours, before setup, breaks and retakes. Mixed services require separate C capacity. One administrator cannot be assumed to do every role.
- **Service-activation impact:** a budget/language choice does not clear a worker or service. An unavailable qualified assessor, safe venue, approved language, actual route, or funded required control means hold/defer; do not trade safety away to hit March.
- **Owner record:** cohort model / roles / language(s) / funding source and ceiling / revised or retained targets: `________________`; quote owner and date: `________________`.

### 6 — Exact professional reviews and operational sign-offs

**Status:** OPEN · prior A2-F D01–D15; A2-E register; A2-G §§7–10; no named reviewer or professional sign-off is evidenced in the inspected materials.<br>
**Owner choice:** Commission competent reviewers for the exact scopes below and record their written dispositions. The owner may appoint reviewers and accept business residual risk, but cannot turn an absent professional finding into a pass or exemption.

- **Recommendation (not approval):** commission a cross-cutting training/assessment/safety/legal/privacy review and a competent technical reviewer for every exact C service. Verify reviewer competence, conflicts, scope, method and independence; record the conclusion, source, date and limitations. A2-E marks every checkpoint provisional and requires programme-owner plus independent safety review; its `TECH`, `ENV`, `PRIV`, `LEGAL`, `HYGIENE`, `SAFEGUARD` and `OPS` codes are unresolved review needs, not existing approvals.

#### Cross-cutting review commissions

| Reviewer role to appoint (no person presumed) | Exact work to review |
|---|---|
| Training-programme / learning-design owner | Versioned objectives, exclusions, A/B/C scope, contact-time claims, instructor guides and change control; resolve the older six-module version question. |
| Assessment/measurement specialist | Item blueprint/bank, answer keys, cut-score standard setting, result states, A/B station map, accessibility/equivalent forms, calibration, retakes, appeals and record integrity. |
| Independent safety lead | Every proposed station/prop, stop/no-start, safe distance/no-contact, restart/pause authority, venue/egress, incident route and no-live-hazard controls. |
| Qualified Ugandan legal adviser and relevant authority where appropriate | Written, exact-service determinations for intended scope/geography: credential/permit/registration/business requirements; sanitation/product/waste/water/environment; privacy/media/audio/venue/safeguarding issues as applicable. Record authority/source/date and limitations. No legal opinion has been obtained here. |
| Privacy/data-protection professional + security engineer + records custodian | Purpose and minimization; worker/guarantor/reference/media flows; consent; least privilege; evidence storage/access/audit; correction/appeal; retention, deletion, legal holds, backups and the current policy/code conflicts. |
| Safeguarding / operations owners | Named, available, language-appropriate emergency, harassment, incident, referral and escalation routes; child/vulnerable-person boundaries and outage fallback. If the route is absent, the lesson/station must teach stop/defer/hold—not a fictional contact. |
| Language/accessibility reviewer(s) and worker-support representative | Priority languages, qualified interpreters/translators, independent meaning review, non-coaching protocol, accommodations, fair appeal and deferral when equivalent comprehension cannot be confirmed. |
| Identity/guarantor verification lead | Required ID evidence, actual image review access, guarantor purpose and consent provenance, human source/verification process, status ownership and KYC-to-guarantor dependency. |

#### Exact-service technical reviews to commission

| Service ID | Competence that must be evidenced for this exact service before its station/scope can be accepted |
|---|---|
| `srv_036` Deep Home & Move-In Cleaning | Deep/move-in cleaning sequence, product/label and segregation boundaries, room/access consent, contamination and wet-floor stop rules, damage and waste/referral boundary. |
| `srv_037` Routine Domestic House Cleaning | Routine-clean scope/checklists distinct from deep cleaning, household/privacy/property boundaries, occupants/pets/cords/floors and truthful closeout. |
| `srv_044` Hand Washing & Line Drying | Fabric-care labels, manual wash/sort boundaries, clean/contaminated separation, ergonomic stops, water and wastewater disposition. |
| `srv_045` Ironing & Wardrobe Organization | Textile/garment care, heat boundaries, cold/nonpowered simulation, cord/fault no-touch rule and private-wardrobe consent. |
| `srv_046` Shoe & Sneaker Deep Care Cleaning | Footwear materials, product compatibility, ventilation, adverse-test stop, damage limits and disposal; no mold/unknown solvent handling. |
| `srv_050` Garden Bed Planting & Weed Control | Manual horticulture/planting scope, plant/utility stop boundaries, hand-tool safety, chemical exclusion and environmental/waste rules. |
| `srv_051` Compound Leaf Raking & Sweeping | Ground-level manual grounds work, sharp/fire/waste refusal, walkway/egress and safe-load limits; actual disposal route. |
| `srv_102` Mobile Car Foam Wash & Vacuum | Stationary detailing scope, vehicle/property boundary, water/power separation, authorized bay, runoff/wastewater/site and damage process. |
| `srv_104` Car Interior Deep Shampoo & Leather Care | Interior material/moisture technique, contamination stop, electronics and child-restraint/seatbelt/airbag/SRS no-touch/no-repair boundaries. |
| `srv_106` Men's Doorstep Haircut & Beard Trim | Adult-first barbering/grooming scope, sanitation, consent/skin stop, assessor competence and any local credential/sanitation disposition; preserve inert-only blade refusal. |
| `srv_107` Women's Braiding, Dreadlocks & Weaving | Exact braiding/weaving technique, tension/comfort checks, product/adhesive/heat and hygiene boundaries, consent and reaction stop. |
| `srv_109` Bridal & Event Makeup Application | Non-invasive makeup technique, sanitation/single-use applicators, product and eye/skin reaction stop, touch/image permissions. |
| `srv_122` Event Photography & Portrait Shoots | Still-photo scope, subject/client/venue permission, adult-only draft boundary, safe equipment/egress, rights-cleared media and retention. |
| `srv_123` Event Videography & Highlight Reel | Video **and audio** scope, multi-party/no-film permissions, adult-only draft boundary, safe rig/cable/egress, restricted raw-file handling/deletion. |

- **Alternatives / consequences:** (a) commission the full role set in parallel—cost/time, but establishes evidence; (b) sequence reviews for services the owner later prioritizes while keeping every service in the design pool—lower initial workload but no unreviewed service can proceed; (c) defer a service whose reviewer, route or disposition is unavailable—delays that service but preserves safety. One generalist or a related service assessor is not a substitute for the exact expertise listed.
- **Expertise limit:** reviewers must make findings within demonstrated competence and jurisdiction. This repository review did not consult a regulator, verify a credential, perform a safety inspection, validate assessment psychometrics, or approve any route, product or translation.
- **Training-delivery impact:** no live cohort/practical until the applicable stations, materials, emergency/referral route, assessors, venue and language process have the required written reviews. Never use real chemicals, biological material, mold, sharps/live blades, live power, hot irons, traffic, moving vehicles, children, vulnerable participants, customer premises or actual customer data/media for these proposed checkpoint practices.
- **Service-activation impact:** unresolved legal, safety, hygiene, operational, privacy, venue or exact-service technical finding holds only the affected service; a course score or absence of a platform licence key cannot waive it.
- **Owner record:** reviewer roles/names and competence evidence: `________________`; scopes assigned and due dates: `________________`; written findings / limitations / holds: `________________`.

### 7 — Engineering authorization, exact-service eligibility and independent pilot decisions

**Status:** OPEN · prior A2-F D13–D15; A2-G §6 and §11; A2-H §9.<br>
**Owner choice:** After the other owner decisions and relevant professional input, should the next engineering milestone be a **design-only evidence contract and fail-closed acceptance-test specification**? Any implementation must receive a later, separate explicit authorization.

- **Plain-English meaning:** decide how trusted attendance and assessment will be linked to the right worker, course version and exact service, and how the platform will refuse a service when any required evidence is missing, stale, disputed or unconfirmed. This does not authorize a code change now.
- **Current source boundary:** local study-note ticks are not authoritative; the worker review request accepts no module scores/evidence; `reviewWorkerTraining` currently refuses `APPROVE` until a trusted course/attendance source is configured. Activation is global (approved KYC plus global training completion); inspected activation does not directly require guarantor review or a per-service result. The quote path has no exact service-ID training/EXPERIENCE lookup. These are current-checkout observations, not permission to alter or bypass behavior.
- **Recommendation (not approval):** after owner decisions, prepare a versioned **Trusted Training Evidence + Exact-Service Eligibility Contract** and negative-test plan. It should keep KYC, guarantor, attendance, A/B completion, exact-service C result, prior `EXPERIENCE`, external credential/legal disposition, per-service eligibility and account activation separate; bind evidence to authenticated worker UID, approved versions and exact `srv_...` ID; define roles, immutable attempt/correction history, audit, privacy/retention and quote/activation rechecks. Keep missing/unknown/`NOT_OBSERVED` states fail-closed. Do not change the current `APPROVE` refusal in this task.
- **Required negative tests before any separately authorized implementation:** missing, malformed, stale, conflicting or inaccessible evidence; `NOT_OBSERVED`; unknown service ID; another service’s pass; absent KYC or owner-required guarantor disposition; missing/withdrawn consent; wrong evidence owner/path or missing object; direct client writes; quote retries/races; global `COMPLETED` with no exact-service result. The test plan must verify no cross-service inheritance and no bypass by a global activation bit.
- **Alternatives / consequences:** (a) design the contract and tests only—recommended next step, closes ambiguity before code but does not itself create capability; (b) leave engineering unchanged—preserves current controls but leaves training approval blocked and no per-service gate; (c) jump directly to implementation/global completion shortcut—not recommended and not authorized, because decisions, data contracts, privacy/security review and exact-service checks are unresolved.
- **Expertise limit:** owner chooses the operating policy and may authorize a scoped engineering milestone. Backend/Android/security/privacy/records reviewers must specify and test evidence, access, retention and enforcement. Engineering cannot decide what counts as lawful experience, a valid credential, safe work or a legal exemption.
- **Training-delivery impact:** no completion/approval record may be created or inferred from a cohort until an authorized trusted evidence source exists and is tested. An in-person session is not app-recorded completion by itself.
- **Service-activation impact:** account activation remains separate; a future exact-service gate must check that service’s current evidence. A training preparation, global completion marker, pilot-candidate preference or pass for another service cannot activate/clear a service.
- **Owner record:** authorize design-only milestone / defer: `________________`; required policy decisions and reviewers first: `________________`; separate implementation authorization reference (if later): `________________`.

#### Independent pilot decision docket — no selection made here

Preserving the design pool does not mean all services must enter a pilot. The owner may record a **planning preference** per exact ID only; any “consider” choice is not delivery, worker activation, service eligibility or a final pilot authorization. Formal go/no-go must wait until that service’s legal, safety, EXPERIENCE, assessment, staffing, funding and technical-enforcement gates are evidenced. A later “not in this pilot” choice does not remove the service from the training-design pool.

| Exact service ID and name | Later pilot disposition — owner to decide independently after gates |
|---|---|
| `srv_036` — Deep Home & Move-In Cleaning | `OPEN` — consider / do not include / defer: `__________` |
| `srv_037` — Routine Domestic House Cleaning | `OPEN` — consider / do not include / defer: `__________` |
| `srv_044` — Hand Washing & Line Drying | `OPEN` — consider / do not include / defer: `__________` |
| `srv_045` — Ironing & Wardrobe Organization | `OPEN` — consider / do not include / defer: `__________` |
| `srv_046` — Shoe & Sneaker Deep Care Cleaning | `OPEN` — consider / do not include / defer: `__________` |
| `srv_050` — Garden Bed Planting & Weed Control | `OPEN` — consider / do not include / defer: `__________` |
| `srv_051` — Compound Leaf Raking & Sweeping | `OPEN` — consider / do not include / defer: `__________` |
| `srv_102` — Mobile Car Foam Wash & Vacuum | `OPEN` — consider / do not include / defer: `__________` |
| `srv_104` — Car Interior Deep Shampoo & Leather Care | `OPEN` — consider / do not include / defer: `__________` |
| `srv_106` — Men's Doorstep Haircut & Beard Trim | `OPEN` — consider / do not include / defer: `__________` |
| `srv_107` — Women's Braiding, Dreadlocks & Weaving | `OPEN` — consider / do not include / defer: `__________` |
| `srv_109` — Bridal & Event Makeup Application | `OPEN` — consider / do not include / defer: `__________` |
| `srv_122` — Event Photography & Portrait Shoots | `OPEN` — consider / do not include / defer: `__________` |
| `srv_123` — Event Videography & Highlight Reel | `OPEN` — consider / do not include / defer: `__________` |

## 3. Owner choices, professional reviews and decisions that must wait

### Owner choices that may be recorded now (without approving delivery)

- Whether to retain the A/B/C counts and proposed durations as the baseline for further review; keep all 14 candidates regardless.
- Whether to commission assessment standard-setting, checkpoint/source reconciliation and the proposed `NOT_OBSERVED` rule for professional review.
- The business policy to develop for per-service prior-work evidence and informal alternatives; not the final acceptance of any particular worker evidence.
- Whether the owner’s intended policy requires guarantor approval before KYC approval, activation, or both; specify the exact intended dependency for reviewers to test.
- Preferred cohort model, priority languages, planning budget/funding responsibility, one-administrator remit and whether to retain or re-baseline date targets.
- Whether, after these decisions and review inputs, to authorize the design-only engineering milestone in Area 7.

### Matters reserved for competent professional / authority disposition

- Exact-service scope and technical boundaries; safe station, products/materials, equipment and stop/restart procedure.
- Assessment blueprint, cut scores, accessible equivalence, valid station/result semantics and assessor competence/calibration.
- Ugandan legal, permit, registration, sanitation, privacy/media, environmental/wastewater and venue questions for each intended exact scope.
- Identity/guarantor verification method, consent provenance, privacy purpose, retention/deletion and security design.
- Actual emergency, safeguarding, referral, incident, water/waste and operational contact routes; translation/interpreter equivalence.

No reviewer is named or presumed qualified by this tracker. A missing or contradictory review remains open; do not invent an answer or a route.

### Decisions that must wait

- Any live cohort, real learner assessment, production training record, worker completion/pass, KYC or guarantor approval, service eligibility, service activation, quote authorization or deployment.
- Any formal March 2027 pilot go/no-go for an exact service until its required professional and operational gates and future fail-closed enforcement are complete. The per-service docket above is intentionally blank.
- Any production change to KYC/guarantor, activation, training approval, catalogue or quote logic until policy, privacy/security review, exact-service design and a separate implementation authorization exist.
- Any claim that a local licence gate is legally complete, that `EXPERIENCE` is verified, or that stated 5/6/7-year retention periods are legally required or consistently enforced.

## 4. Recommended next engineering milestone after owner decisions

**Milestone:** `Trusted Training Evidence + Exact-Service Eligibility Contract and Acceptance-Test Design` — design and test specification only; no source changes are included in A2-I.

**Entry conditions:** the owner has recorded the relevant decisions in Areas 1–6; required professional findings are attached or explicitly kept as blocking open items; the exact service(s) under any future pilot consideration are independently named; privacy, retention and identity/guarantor dependencies are not assumed.

**Deliverables:**

1. Versioned state/dependency diagram distinguishing worker identity/KYC, guarantor review/consent, attendance, A/B module outcomes, each exact C outcome, prior EXPERIENCE, external credential/legal disposition, service eligibility and account activation.
2. Minimal evidence contract bound to authenticated worker UID, approved programme/module versions and exact service ID; role-controlled writes, immutable attempts/corrections, audit and no duplicated sensitive identity/customer media by default.
3. Explicit hold/pass/fail/`NOT_OBSERVED` semantics, policy-specific prerequisite matrix, retention/deletion/access design and quote/activation enforcement points.
4. Negative acceptance tests for every missing, stale, malformed, unknown, conflicting, wrong-service, wrong-owner, inaccessible and retry/race case listed in Area 7; prove global completion and catalogue metadata cannot grant exact-service eligibility.
5. Independent privacy/security/engineering review and a separate implementation proposal with scope, migration/backward-compatibility plan, deployment/rollback plan and cost/timeline estimates.

Only after the design passes review should a separate task request explicit implementation authorization. Until then, retain the current fail-closed training approval and all other security controls.

## 5. Decision record template — blank by design

Use one record per grouped area and one separate record per future exact-service pilot go/no-go. Fill only after explicit owner confirmation; attach professional findings separately.

| Field | Owner / reviewer completion |
|---|---|
| A2-I area / prior A2-F decision IDs |  |
| Accountable owner and role |  |
| Exact decision wording, scope and options considered |  |
| Recommendation accepted, amended or declined |  |
| Professional reviewer, demonstrated competence and role |  |
| Sources, versions, review date, scope and limitations |  |
| Conditions, unresolved dissent, hold/stop triggers |  |
| Training-delivery consequences |  |
| Exact service IDs and activation consequences |  |
| Separate engineering/delivery authorization reference, if any |  |
| Decision date and immutable record reference |  |
| Status (`OPEN` until explicitly confirmed) |  |

## 6. Source basis and limitations

Reviewed for this A2-I preparation: `SKILLS_EXCHANGE_A2F_OWNER_DECISION_REGISTER.md`; `SKILLS_EXCHANGE_A2F_OWNER_REVIEW_PACKAGE.md`; `SKILLS_EXCHANGE_A2G_FEASIBILITY_AND_SAFETY_VALIDATION.md`; `SKILLS_EXCHANGE_A2H_FINAL_OWNER_DECISION_PACKAGE.md`; `SKILLS_EXCHANGE_WORKER_TRAINING_PROGRAMME_DRAFT.md`; `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md`; `SKILLS_EXCHANGE_TRAINING_CRITICAL_CHECKPOINT_REGISTER_DRAFT.md`; and read-only current-working-tree checks of `ServiceTaxonomy.kt`, KYC/guarantor/training/activation code, quote/licensing code, Firestore/Storage boundaries and privacy/retention/deletion documents.

This is a repository/document desk review only. No external legal or professional source, Ugandan authority, credential issuer, supplier, venue, emergency/referral route or qualified reviewer was consulted or validated. No deployed-release comparison, live assessment, user/worker record creation, app-source/rules edit, implementation, deployment, service approval, or activation was performed. Source observations describe the dirty working-tree snapshot only.
