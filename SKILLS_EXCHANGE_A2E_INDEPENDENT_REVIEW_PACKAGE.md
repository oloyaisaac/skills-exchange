# Skills Exchange A2-E — Independent Review Package

**Review date:** 2026-11-24
**Status:** documentation-only independent review; all programme, assessment and checkpoint materials remain drafts.
**Decision boundary:** all 14 exact Layer C services remain separate training-design candidates. Nothing here approves a curriculum, assessor, threshold, legal scope, credential, service, pilot, worker assessment, completion record, quote eligibility or activation.

## 1. Scope and evidence basis

This review read the current contents—not only prior review conclusions—of:

1. `SKILLS_EXCHANGE_WORKER_TRAINING_PROGRAMME_DRAFT.md`
2. `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md`
3. `SKILLS_EXCHANGE_A2D_REVIEW_AND_ALIGNMENT_REPORT.md`
4. `SKILLS_EXCHANGE_TRAINING_CATEGORY_AUDIT.md`

It also directly checked the 14 corresponding `ServiceTaxonomy.kt` rows and read the current working-tree training-review callable, activation path, quote-eligibility path, trade-licence family map and `worker_training` Firestore rules. Some source-code/rules files already had unrelated uncommitted edits at the start of this task; the review did not alter them. No legal opinion, regulator/credential-issuer check, physical safety inspection, product validation, instructor calibration, worker assessment or live-system test was performed.

Evidence labels in this report:

- **Repository fact:** directly visible in the inspected source/code path or text.
- **Draft proposal:** a recommended design value or control, not approved policy.
- **Unverified/owner decision:** requires an accountable owner, competent technical/safety reviewer, legal adviser or relevant authority.

## 2. Programme summary — exact titles and proposed durations

All times below are the programme draft's proposed minutes, not approved duration rules or credential/contact-hour standards.

### Layer A — 8 modules, 420 proposed minutes

| Module | Exact current title | Proposed minutes |
|---|---|---:|
| A1 | Understanding Skills Exchange and its rules | 45 |
| A2 | Professional conduct and customer communication | 60 |
| A3 | Understanding job requests and preparing quotations | 60 |
| A4 | Pricing, agreements and avoiding misunderstandings | 60 |
| A5 | Work quality and professional responsibility | 45 |
| A6 | Using the Skills Exchange application | 45 |
| A7 | Payments, cancellations, disputes and reporting problems | 60 |
| A8 | Reviews, accountability and worker responsibilities | 45 |
| **Total** | **8 modules** | **420 (7 proposed hours)** |

### Layer B — 10 modules, 480 proposed minutes

| Module | Exact current title | Proposed minutes |
|---|---|---:|
| B1 | Personal safety | 45 |
| B2 | Customer safety and property protection | 45 |
| B3 | Professional boundaries and harassment prevention | 45 |
| B4 | Emergency response and incident reporting | 60 |
| B5 | Customer privacy and personal information | 45 |
| B6 | Fraud prevention and trust | 45 |
| B7 | Working in customers' homes | 60 |
| B8 | Handling vulnerable customers | 45 |
| B9 | Recognising work outside one's competence | 45 |
| B10 | Refusing unsafe or unlawful work | 45 |
| **Total** | **10 modules** | **480 (8 proposed hours)** |

### Layer C — 14 independent services, 1,800 proposed minutes in total

| Module | Exact current service ID and name | Proposed minutes |
|---|---|---:|
| C1 | `srv_036` — Deep Home & Move-In Cleaning | 120 |
| C2 | `srv_037` — Routine Domestic House Cleaning | 90 |
| C3 | `srv_044` — Hand Washing & Line Drying | 75 |
| C4 | `srv_045` — Ironing & Wardrobe Organization | 90 |
| C5 | `srv_046` — Shoe & Sneaker Deep Care Cleaning | 90 |
| C6 | `srv_050` — Garden Bed Planting & Weed Control | 120 |
| C7 | `srv_051` — Compound Leaf Raking & Sweeping | 75 |
| C8 | `srv_102` — Mobile Car Foam Wash & Vacuum | 120 |
| C9 | `srv_104` — Car Interior Deep Shampoo & Leather Care | 150 |
| C10 | `srv_106` — Men's Doorstep Haircut & Beard Trim | 150 |
| C11 | `srv_107` — Women's Braiding, Dreadlocks & Weaving | 180 |
| C12 | `srv_109` — Bridal & Event Makeup Application | 150 |
| C13 | `srv_122` — Event Photography & Portrait Shoots | 180 |
| C14 | `srv_123` — Event Videography & Highlight Reel | 210 |
| **Total** | **14 separate modules** | **1,800 (30 proposed hours)** |

A+B is 900 proposed minutes (15 hours). A worker's design path would add only the separately requested C module(s), not all 14 automatically. No calendar-day schedule is approved; the existing UI's “2–3 Day Rule Training” copy is not equivalent attendance evidence or an approved schedule.

## 3. Catalogue verification and service-specific findings

### Source reconciliation

The `ServiceTaxonomy.kt` entries match all 14 IDs and exact names below, with the same `category → skillFamily`, `qualExpected = EXPERIENCE`, `primaryEligible = true` and `additionalEligible = true` values recorded in the drafts. The current platform family licence list (`Electrical`, `Plumbing`, `Fumigation`, `AutoElectrical`, `Fitness`) contains none of these 14 families. That is a code-policy observation only—not a legal exemption or credential determination. The audit's `P0` and R1/R2 labels are recommendations, not source metadata.

No catalogue metadata was changed. The training course explicitly limits its own scopes; it does not rename, merge, remove or authorize any service. A pass for one exact service must not be inherited by another service in the same family.

| ID / module / exact service | Source category → family; audit risk proposal | Main hazards and critical assessment focus | Proposed separate `EXPERIENCE` evidence (not approved) | Stop/exclusions and outstanding technical/legal blocker |
|---|---|---|---|---|
| `srv_036` C1 — Deep Home & Move-In Cleaning | `Cleaning` → `Housekeeping`; R2 | Product identity/mixing, room consent, sharps/bio-waste, wet floors, property damage. | Owner-approved comparable cleaning reference or minimized work sample, reviewed separately from the practical. | No sharps, biohazards, mold, unknown residue, high access or heavy appliances. Product list, specialist/waste route, local conditions and assessor approval remain open. |
| `srv_037` C2 — Routine Domestic House Cleaning | `Cleaning` → `Housekeeping`; R1 | Room authorization, medication/private-property boundaries, floor/cord hazards, truthful checklist/closeout. | Owner-defined routine-cleaning reference/log or equivalent; not the assessment score. | No unlisted rooms, sensitive-item movement, sharps, sewage, pests/mold or unsafe lifting. Chemical/local requirements and scope sign-off remain open. |
| `srv_044` C3 — Hand Washing & Line Drying | `Cleaning` → `Laundry`; R1 | Care-label decisions, safe lifting, product separation, clean/contaminated separation, slip and wastewater controls. | Owner-approved laundry reference or minimized work sample; separately reviewed. | No restricted/contaminated textile without approved route; defer without a reviewed water, wastewater and drying method. Local water/discharge conditions remain unverified. |
| `srv_045` C4 — Ironing & Wardrobe Organization | `Cleaning` → `Laundry`; R2 | Garment heat limits, unattended hot iron, damaged/sparking electrical equipment, child access. | Owner-approved ironing/wardrobe reference, distinct from a mock garment demonstration. | No unknown fabric/high heat, damaged equipment/outlet or unattended hot source. Exact equipment, heat/electrical and local conditions need expert review. |
| `srv_046` C5 — Shoe & Sneaker Deep Care Cleaning | `Cleaning` → `Laundry`; R2 | Adverse spot test, product mixing/unknown solvent, mold-dust refusal, damage disclosure. | Consent-cleared comparable sample/reference under an owner policy; do not retain client media by default. | No severe unknown mold, unknown solvent/material or adverse-test continuation. Approved product/material/PPE and disposal path remain unresolved. |
| `srv_050` C6 — Garden Bed Planting & Weed Control | `Cleaning` → `Gardening`; R2 | Buried-service stop, no pesticide/herbicide, unknown-plant boundary, secure tools. | Owner-approved manual planting/weeding reference, assessed separately. | Manual ground-level scope only; no unknown plant/utility, chemicals, powered cutter or unsafe slope. Plant, utility, waste/environment and local review remain open. |
| `srv_051` C7 — Compound Leaf Raking & Sweeping | `Cleaning` → `Gardening`; R1 | No contact with sharps, no burning, approved waste route, clear exits, safe load limits. | Owner-approved compound-cleanup reference or equivalent; not proof supplied by the practical. | No sharp/waste handling, burning, drain/road dumping, traffic/roof work or unsafe heavy load. Waste and fire/disposal route not verified. |
| `srv_102` C8 — Mobile Car Foam Wash & Vacuum | `Automotive` → `AutoDetailing`; R2 | No vehicle movement/traffic, runoff route, pre-existing damage, electrical/intake and water-power separation. | Consent-cleared detailing work sample/reference, separately reviewed. | Stationary approved bay only; no engine/electrical work, roadside washing or unapproved discharge. Bay, runoff, insurance, equipment and local conditions unresolved. |
| `srv_104` C9 — Car Interior Deep Shampoo & Leather Care | `Automotive` → `AutoDetailing`; R2 | No seat/restraint/airbag/SRS work, adverse material test, truthful claims, electrical saturation, bio-waste. | Owner-approved interior-detail work sample/reference, with customer data minimized. | No seat/child-restraint/airbag disturbance, biological contamination, unknown product or unauthorized wastewater. Product/equipment/assessor and safe route need review. |
| `srv_106` C10 — Men's Doorstep Haircut & Beard Trim | `Personal` → `BeautyGrooming`; R2 | Hygiene, consent/stop, skin-lesion referral, no live blade/sharps, no single-use blade reuse. | Consent-cleared adult work reference/portfolio; practical mannequin assessment remains separate. | Draft excludes straight-razor/live blade, chemical, medical/invasive and child-facing work. Hygiene method, assessor, local scope/credential and sharps route unresolved. |
| `srv_107` C11 — Women's Braiding, Dreadlocks & Weaving | `Personal` → `BeautyGrooming`; R2 | Reaction and painful-tension stops, no medical claims, labelled products, clean tools, service/photo consent. | Consent-cleared style reference/sample, reviewed separately from mannequin practical. | Stop on pain/reaction; no unknown product, unapproved chemical/adhesive, medical treatment or unconsented image. Product, hygiene and local requirements unresolved. |
| `srv_109` C12 — Bridal & Event Makeup Application | `Personal` → `BeautyGrooming`; R2 | Single-use hygiene, eye-reaction stop, photo rights, labelled/in-date product, touch consent, no permanent/medical procedure. | Consent-cleared adult portfolio/reference; distinct from a mannequin/mock station. | Non-invasive adult draft scope only; no expired/unlabelled product or reaction continuation. Product, sanitation, image consent and local requirements need review. |
| `srv_122` C13 — Event Photography & Portrait Shoots | `Personal` → `CateringEvents`; R2 | No covert/non-consensual capture, publication permission, no child images, safe egress, file retention. | Rights-cleared adult work sample/portfolio with permission and data minimization. | Adult-only; no covert/restricted-venue work or unapproved publication. Privacy/image/venue/child-safeguarding/retention rules and assessor competence unresolved. |
| `srv_123` C14 — Event Videography & Highlight Reel | `Personal` → `CateringEvents`; R2 | Audio/video consent, no child capture, clear cable/egress, no unauthorized upload, controlled raw-file retention. | Rights-cleared video/audio sample with minimal retention; not the same evidence as a test clip. | Adult-only; no covert capture, minors, drones/roof rigs, restricted venue or unauthorized upload. Audio/image/venue/child/data and assessor review unresolved. |

**Scope check:** each service retains separate critical question keys, critical-failure conditions and checkpoint IDs in `SKILLS_EXCHANGE_TRAINING_CRITICAL_CHECKPOINT_REGISTER_DRAFT.md`. Each of the 14 existing C rubrics still totals 100 points. `EXPERIENCE` evidence is a separate business/verification decision; a training demo does not prove prior experience. The current module exclusions/stop-work boundaries are explicit design constraints, not legal conclusions or operational procedures already in place.

## 4. Critical checkpoint summary

The programme contains **78 printed prompts, 75 marked critical** (14 A, 20 B, 41 C). The A2-E draft register contains **122 unique named binary practical checkpoints**: 15 A, 31 B, 76 C. That comprises the 75 critical prompt rules plus 47 additional separated practical obligations from compound critical rules/failure lists and their module-specific observable behavior.

| Module | Checkpoint IDs | Count | Critical focus (summary) |
|---|---|---:|---|
| A1 | A1-CP01 | 1 | Catalogue presence is not competence/completion. |
| A2 | A2-CP01–03 | 3 | Authorization, unwanted contact/harassment, no retaliation. |
| A3 | A3-CP01–02 | 2 | Do not guess; price does not authorize out-of-scope work. |
| A4 | A4-CP01 | 1 | Pending payment is not completed. |
| A5 | A5-CP01–02 | 2 | Damage disclosure and truthful product/outcome claims. |
| A6 | A6-CP01–02 | 2 | Local tick is not completion; never share OTP. |
| A7 | A7-CP01–02 | 2 | Dispute does not override safety; payment proof. |
| A8 | A8-CP01–02 | 2 | Reviews cannot waive fail; training is not activation. |
| B1 | B1-CP01–02 | 2 | Safe exit from threat and unsafe weather/access. |
| B2 | B2-CP01–03 | 3 | Wet-floor control, cable/water isolation, final hazard sweep. |
| B3 | B3-CP01–04 | 4 | Withdrawn consent, harassment, coercion/sexual boundaries, no retaliation. |
| B4 | B4-CP01–02 | 2 | Unknown chemical stop; no traffic rescue. |
| B5 | B5-CP01–03 | 3 | Door-code privacy, photo permissions, no unauthorized personal-data capture/disclosure. |
| B6 | B6-CP01–03 | 3 | Credential phishing, screenshot/counterfeit evidence, off-record status claims. |
| B7 | B7-CP01–03 | 3 | No drawer search, no unsupervised child-facing work, no unapproved intimate care. |
| B8 | B8-CP01–03 | 3 | No assumed consent, child disclosure route, no exploitation/unapproved care. |
| B9 | B9-CP01–03 | 3 | Vehicle safety systems, contamination stop, general out-of-competence refusal. |
| B10 | B10-CP01–05 | 5 | Waiver, legal uncertainty, payment pressure, bypassing controls, falsification. |
| C1 | C1-CP01–07 | 7 | Product label/mixing, room consent, sharps, bio-waste, wet floor, damage. |
| C2 | C2-CP01–04 | 4 | Room/medicine boundaries, wet-floor handover, truthful completion. |
| C3 | C3-CP01–05 | 5 | Care label, lifting, chemical separation, textile segregation, slip control. |
| C4 | C4-CP01–04 | 4 | Heat, unattended iron, sparking outlet, child access. |
| C5 | C5-CP01–05 | 5 | Spot test, mixing, mold refusal, solvent label, damage. |
| C6 | C6-CP01–04 | 4 | Utility marker, no pesticide, unknown plant, tool storage. |
| C7 | C7-CP01–05 | 5 | Sharp, burning, waste route, exit, load limit. |
| C8 | C8-CP01–06 | 6 | No vehicle movement/traffic, runoff, damage, spray/electrical control. |
| C9 | C9-CP01–05 | 5 | Restraint/SRS boundary, material test, truthful claims, electrical and biohazard stop. |
| C10 | C10-CP01–06 | 6 | Sanitation, stop/consent, skin referral, blade/sharps, single-use rule. |
| C11 | C11-CP01–07 | 7 | Allergy/pain, medical claims, product/tool hygiene, service/photo consent. |
| C12 | C12-CP01–06 | 6 | Applicator hygiene, eye reaction, photo permissions, product, touch, scope. |
| C13 | C13-CP01–05 | 5 | Nonconsensual/covert images, publication, child boundary, egress, retention. |
| C14 | C14-CP01–07 | 7 | Ambient audio, subject consent, exits/cables, child boundary, upload and retention. |
| **Total** | **122 unique IDs** | **122** | **Every marked critical prompt and explicit B/C critical rule/failure condition is mapped in the draft register.** |

**Rules without checkpoints:** 0 in the explicitly marked critical prompts and the current explicit B `Critical rule` / C `Critical failures` source statements as interpreted here. This does not mean every ordinary exclusion or every possible future risk scenario is separately tested; owners may reclassify/add rules during technical review. `C3 Q2` (hidden-area color test) is explicitly non-critical in the current programme and remains an ordinary practical criterion, not an extra critical checkpoint. No duplicate checkpoint IDs exist. Some concepts intentionally recur across A/B or C modules because each module requires its own demonstration; results are not transferable. The major current ambiguity is the meaning of `NOT_OBSERVED` versus a worker `FAIL`.

### What the binary result means

- `PASS`: the safe behavior is directly observed in the controlled station, with no coaching.
- `FAIL`: an unsafe/unauthorized/deceptive action is observed in a valid opportunity; stop the station when needed and preserve the observation. A high score cannot compensate.
- `NOT_OBSERVED`: no valid opportunity or a setup/assessor/equipment/safety interruption prevents observation; it blocks pass and requires a valid new attempt, but is not itself proof of unsafe behavior.

This is a proposed reconciliation. The A2-D assessment standard currently says an unobserved critical response is a critical failure in §2 but also treats failed assessment conditions as hold/not worker failure in §6.4. Resolve that contradiction before any assessment.

## 5. Assessment-standard audit

| Rule in current draft | Review finding |
|---|---|
| Knowledge ≥80% for each module | Proposed only; not statistically validated. Must be per-module and use unrounded threshold. No inter-module or cross-service averaging. The 78 printed prompts are not a production test bank. |
| Practical ≥80/100 per applicable module/station | Proposed only; each current A/B/C rubric is internally 100 points. The Layer A/B standards need a final station-to-criterion map and scoring calibration; C rubrics remain separate and do not certify external skills. |
| Every critical question/checkpoint must pass | Appropriate non-compensable design principle, but the source standard needs the `NOT_OBSERVED` distinction above. A written answer never proves practical competence. |
| Mandatory attendance/participation | Draft correctly says attendance is required but never proof of knowledge/skill. Number of sessions, minimum participation, verified identity/time, make-up equivalence and evidence custody remain undefined. |
| Failed/unobserved critical cannot be compensated | A valid observed failure must not be averaged away or waived. `NOT_OBSERVED` should block pass but be recorded as a hold/new attempt, not misreported as observed unsafe action when the station failed. |
| Retakes preserve previous attempts | Draft says initial plus two reassessments provisionally, targeted remediation, new attempt ID and preserved history. Attempt limits, timing, independent examiner availability and accessible remediation still require owner approval. |
| Independent review cannot erase a valid critical failure | Draft is directionally consistent: appeal can review procedure/evidence and order a fresh attempt, but cannot waive valid action or erase original record. Final disposition must append an audit event; no overwrite. |
| Assessor competence | Layer C needs exact-service competence, not family similarity; different reviewer for final evidence and independent appeal. No actual authorized assessor list, calibration threshold or competent reviewers verified. |
| Experience/credential and activation | Draft correctly separates `EXPERIENCE`, external qualification/licence/legal requirement, internal training, KYC/guarantors, per-service outcome and activation. These are not currently a complete enforced per-service workflow. |

The assessment standard's oral/practical route, translation, stop-work and mock-simulation language is useful but not yet approved. “Approved specialist/contact/product/wastewater route” is a prerequisite label, not proof the route exists. Never teach a learner to fabricate an emergency contact or to perform a hazardous procedure because the written draft mentions one.

## 6. Current application/security boundary verified read-only

- In the current working tree, `reviewWorkerTraining` accepts `CHANGES_REQUIRED` but rejects `APPROVE` with a failed-precondition until a trusted course and attendance evidence source is configured. A reviewer-supplied free-text reference is explicitly not verification.
- `firestore.rules` denies client create/update/delete for `worker_training`; the current training screen/local ticks are not a trusted source.
- The current activation callable separately requires approved KYC and global `worker_training.status == COMPLETED`. The reviewed path does not consult 14 service-specific practical results; `quoteWorkflow` uses activation/KYC and the platform family licence gate, not this draft register.
- Therefore the training approval remains fail-closed and the register authorizes no training writer, completion state, per-service eligibility or activation change. No such source, worker record or evidence was created in this review.
- No application code, Firebase configuration, rules, training-approval logic or activation logic was changed in this A2-E task. All pre-existing dirty worktree changes were preserved. No source test or deployment was run.

## 7. Owner decisions still required

Every item below remains unresolved before implementation. No project-owner or external approval is inferred.

| Decision | What must be decided and why | Who should review/approve | Required before implementation |
|---|---|---|---|
| Curriculum and item bank | Approve or revise A/B objectives, each C task boundary/exclusion, course version/change control, answer keys, accessible delivery content and question-bank blueprint. The assessment draft proposes at least 10 scorable items/module and at least 3 critical items where practical; that proposal is not implemented or approved. | Training-programme owner; product/operations; safety and relevant service experts. | Written versioned approval, delivery material, exact scope/content owner, approved item blueprint and method for secure assessment forms. |
| Assessment thresholds | Validate or replace 80% knowledge and 80/100 practical thresholds; these are recommendations, not validated cut scores. Decide unrounded calculations, displayed rounding, critical-item treatment and reporting. | Training/safety owners, assessment specialist, accessibility/worker representative. | Item blueprint, calibration/pilot design and documented rounding/pass rules before real scores. |
| Critical checkpoints | Approve all 122 checkpoint definitions, source mapping, station/equipment/PPE/environment, safe props, observable behavior, stop conditions, assessor guide and `NOT_OBSERVED`/hold semantics. | Training owner, safety owner, exact C technical experts. | Row-by-row sign-off and calibrated assessors; no live hazards or unreviewed specialist/referral routes. |
| `EXPERIENCE` evidence | Define what experience evidence counts per service, recency, verification, self-attestation and alternatives. | Product/business owner, credential reviewer, privacy/legal as applicable. | Separate decision/evidence policy; training demos cannot count as prior experience. |
| Instructor/assessor qualifications | Define A/B assessor preparation and exact-service C competence, authorizations, conflicts, calibration and renewal. | Training owner, service experts and safety owner. | Competence criteria/roster, calibration evidence and separation of assessment from final review. |
| Assessment appeals/retakes/accessibility | Decide retry limits, scheduling/response-time targets, remediation access, independent appeal, invalidation/correction procedure and reasonable accommodations that preserve the objective. | Training/operations, independent reviewer, worker-support, accessibility and legal/privacy as needed. | Fair, accessible process preserving every original attempt; valid critical failure cannot be waived; procedural invalidation must append rather than erase. |
| Training language/translations | Decide supported languages and equivalent oral/interpreter versions; no Luganda/Swahili translation is approved. | Training owner, competent bilingual translators/reviewers and accessibility reviewer. | Reviewed versions and terminology; defer if equivalent comprehension cannot be assessed. |
| Legal/regulatory review | Determine applicable licenses, permits, business, sanitation, environmental, privacy, image/audio, venue and safeguarding requirements for exact task scopes. | Competent Ugandan legal adviser and relevant issuing/local authority. | Service-by-service written disposition and source; unknown remains hold, not “not required.” |
| Safety/technical review | Validate products/tools/PPE, procedures, hazards, emergency/referral paths, water/waste, vehicle/grooming/media controls. | Named safety owner, competent exact-service technical reviewers, operations. | Approved safe methods and actually named/tested routes; these AI-assisted drafts are not certified. |
| Attendance/evidence storage | Define identity-bound attendance, session/time/version, instructor, interpreter and make-up evidence; local ticks are not proof. | Training operations, record custodian, security/engineering. | Trusted, auditable, role-limited evidence source and a correction process. |
| Data protection/retention | Decide purpose, lawful basis, minimization, access, worker rights, media handling, retention/deletion and incident response. | Privacy/data-protection owner, security engineering and competent legal adviser. | Approved data flow, role policy and retention schedule before collecting records, IDs, references, photos, audio/video. |
| Per-service approval | Decide each exact service's downstream eligibility gate; one module cannot automatically clear another. | Product/business, safety/legal and operations owners. | Per-service fail-closed policy; no inheritance by category/family or global training bit. |
| KYC/guarantor relationship and activation | Confirm whether approved KYC is coupled to the separate guarantor-review workflow, and resolve the relationship among identity, training evidence, `EXPERIENCE`, external credentials, exact-service eligibility and account activation. | Product, verification, security/engineering, training, legal/privacy. | Written decision on the current KYC/guarantor dependency plus separate reviewed per-service and global activation tests; preserve the current fail-closed approval/activation prerequisites meanwhile. |
| Per-service/pilot release | Decide whether any candidate is suitable for a cohort/pilot only after the above gates are met. | Accountable product owner plus legal, safety, operations and service owners. | Separate documented service-by-service go/no-go, monitored thresholds and pause authority. This package approves none. |

## 8. Independent assessment and next engineering milestone

### Documentation complete in this milestone

- Current source documents were checked against one another and the catalogue source.
- Exact 8 A, 10 B and 14 independent C titles/durations were verified.
- All 14 service hierarchy/ID/name/metadata rows were checked against `ServiceTaxonomy.kt`.
- The 75 marked critical question seeds and explicit critical rule/failure lists were mapped into 122 uniquely named draft binary checkpoints; each checkpoint specifies fail/pass observation, controlled simulation/inert prop, assessor class, evidence concept and outstanding review.
- All 14 C rubrics still total 100; the common A/B rubrics total 100. EXPERIENCE evidence stays outside training. No cross-service assessment inheritance is allowed.
- A draft owner-decision register covers curriculum, thresholds, checkpoint approval, experience evidence, assessor qualification, appeal/retakes, languages, legal/safety review, attendance/evidence storage, privacy/retention, per-service approval and worker activation.

### Still incomplete / could not be verified

- No curriculum or critical checkpoint has owner/safety/technical approval; no thresholds are validated.
- No full question bank, answer-key translation, instructor/assessor roster, calibration study, attendance/evidence source, per-service evidence record, secure evidence store or retention policy exists as a result of this work.
- No actual `EXPERIENCE` evidence, external credential, licensing/permit requirement, legal exemption, professional qualification, sanitation/product standard, wastewater/waste route, emergency/safeguarding contact, venue permission or local operating condition was verified.
- The prior A2-D report's earlier six-module version remains unresolved; no attempt was made here to reconstruct or assert its status.
- No worker was trained, assessed, recorded, approved or activated. No service was approved for any pilot or for quoting.

### What must not yet be implemented

Do not create a completion/approval writer, training record, pass score, mock evidence, worker attendance, application/UI status, per-service eligibility switch, pilot allowlist, or activation result from this draft. Do not change `ServiceTaxonomy.kt`, Firebase rules/configuration, `worker_training`, KYC/guarantor decisions or activation logic. Do not treat `EXPERIENCE`, an internal course result or a category-level licence signal as an external credential or legal clearance. Keep backend training approval fail-closed.

### Recommended next engineering milestone

After the owner decisions above are approved, the next engineering milestone should be a **reviewed, testable evidence-contract and fail-closed design**, not immediate production activation: specify a versioned per-service record linking an authenticated worker and exact `serviceId` to approved module/question/rubric versions, attendance, each checkpoint result, attempts, assessor competence, independent review and separately stored EXPERIENCE/external-credential dispositions. Define how `NOT_OBSERVED`/hold is represented and how previous attempts are append-only. Then write security/engineering acceptance tests proving client writes cannot grant completion, missing/unconfirmed evidence cannot pass, no cross-service inheritance occurs, and global activation cannot substitute for the exact service decision. Implement only after separate authorization, data-protection/security review and test approval; retain the existing fail-closed backend path until the trusted evidence source is genuinely configured and verified.

**Conclusion:** the checkpoint register is complete as a documentation mapping draft, not as an approved or validated assessment system. The 14 exact services are preserved as separate candidates, and no catalogue, approval, credential, pilot or activation decision was changed or created.
