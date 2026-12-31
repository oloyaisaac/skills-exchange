# Skills Exchange A2-D Review & Alignment Report

**Review date:** 2026-11-24

**Scope:** documentation/design review only

**Status:** review report; the programme and assessment standard remain unapproved drafts

**Decision boundary:** retain all 14 exact services as independent training-design candidates. This report does **not** approve live delivery, any service for the March 2027 Kampala pilot, quoting, per-service eligibility, training completion, or worker activation.

## Executive summary

The current `SKILLS_EXCHANGE_WORKER_TRAINING_PROGRAMME_DRAFT.md` and `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md` now agree on the principal A2-D design boundaries: eight current Layer A modules, ten current Layer B modules, fourteen distinct Layer C service candidates, no cross-service credit, proposed per-module assessment gates, and a strict separation between internal training and identity/KYC, guarantors, `EXPERIENCE` evidence, external credentials, service eligibility and activation.

Repository comparison confirmed that all 14 IDs, exact service names, main categories, skill families and `qualExpected = EXPERIENCE` values in the drafts match `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt`. The catalogue's `primaryEligible` and `additionalEligible` flags are also `true` for these rows. These are catalogue facts only; they are not evidence of experience, a legal determination, an assessment result, a licence, pilot approval or permission to quote.

The programme contains 16 printed A questions, 20 B questions and 42 C questions (78 prompts total). They are examples and answer-key seeds, not the production question bank. After the review's alignment corrections, 75 of the 78 are marked critical; the three non-critical prompts are A1 Q2, A4 Q1 and C3 Q2. The assessment standard's proposed ≥80% knowledge and ≥80/100 practical thresholds, mandatory attendance, critical-failure handling, reassessment schedule, assessor controls and evidence model are not approved or implemented. A separate named binary practical checkpoint is still required for every applicable critical rule/failure; a high rubric score cannot compensate for a failed or unobserved critical checkpoint.

The earlier six-module version remains **unresolved**. Searches of reachable repository history, text in the worktree and the current unreachable-object set did not locate a six-module training programme. The recoverable A2-D programme candidates use A1–A8, B1–B10 and C1–C14. This negative search does not prove the older version never existed; its source, layer mapping, titles, contents and relationship to the current drafts are unknown. The current 8-/10-module drafts have not been silently merged with or represented as a verified revision of that six-module version.

No application code, configuration, catalogue, Firestore rule, callable, KYC/guarantor gate, activation logic, payment control or security control was changed by this review; no worker record or evidence was created; no application test or deployment was run; only documentation-level consistency and source-count checks were performed; and no training approval or activation was granted. There are unrelated pre-existing dirty worktree changes in code/rules and other files; they were left untouched. No files were staged, committed or pushed.

## 1. Scope, method and evidence labels

This review compared the two A2-D drafts against the repository sources listed below, checked the exact catalogue rows and module/question/rubric counts, and recorded unresolved policy and readiness decisions. It did not perform a legal opinion, regulator consultation, credential-issuer check, safety inspection, product validation, instructor calibration study or live technical test. No external legal or technical standard is asserted as verified here.

Labels used in this report:

- **Repository fact:** directly represented in the inspected source or current code path.
- **Draft proposal:** an assessment, safety or operations recommendation in one of the documents; it is not approved policy or a certified procedure.
- **Owner decision / unverified:** requires an accountable owner, competent safety/technical reviewer, legal adviser or relevant authority to decide or verify.

Sources inspected:

- `SKILLS_EXCHANGE_WORKER_TRAINING_PROGRAMME_DRAFT.md`
- `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md`
- `SKILLS_EXCHANGE_TRAINING_CATEGORY_AUDIT.md` (the audit's risk/P0 labels are recommendations, not taxonomy fields)
- `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt`
- `app/src/main/java/com/example/ui/components/ServiceCatalogPicker.kt`, training/KYC UI and repository files cited in the drafts
- `functions/src/index.ts`, `functions/src/tradeLicensing.ts`, `functions/src/quoteWorkflow.ts`, `functions/src/adminRoles.ts`, and relevant `firestore.rules` sections
- `ASSESSMENT_REPORT.md` §§6b–6c and `reviewers/reports/INTEGRATED_AUDIT_2026-11-24.md` for the separate historical review and Kampala pilot-audit context

## 2. Catalogue reconciliation and retained scope

All fourteen rows below remain separate training-design candidates. The source hierarchy is **main category → `skillFamily`**. `P0` and R1/R2 are labels proposed by the audit; they are not catalogue fields. `EXPERIENCE` is the unchanged source metadata value, not proof that experience has been verified.

| ID | Exact source service name | Main category → skill family | `qualExpected` | Audit risk proposal |
|---|---|---|---|---|
| `srv_036` | Deep Home & Move-In Cleaning | `Cleaning` → `Housekeeping` | `EXPERIENCE` | R2 |
| `srv_037` | Routine Domestic House Cleaning | `Cleaning` → `Housekeeping` | `EXPERIENCE` | R1 |
| `srv_044` | Hand Washing & Line Drying | `Cleaning` → `Laundry` | `EXPERIENCE` | R1 |
| `srv_045` | Ironing & Wardrobe Organization | `Cleaning` → `Laundry` | `EXPERIENCE` | R2 |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | `Cleaning` → `Laundry` | `EXPERIENCE` | R2 |
| `srv_050` | Garden Bed Planting & Weed Control | `Cleaning` → `Gardening` | `EXPERIENCE` | R2 |
| `srv_051` | Compound Leaf Raking & Sweeping | `Cleaning` → `Gardening` | `EXPERIENCE` | R1 |
| `srv_102` | Mobile Car Foam Wash & Vacuum | `Automotive` → `AutoDetailing` | `EXPERIENCE` | R2 |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | `Automotive` → `AutoDetailing` | `EXPERIENCE` | R2 |
| `srv_106` | Men's Doorstep Haircut & Beard Trim | `Personal` → `BeautyGrooming` | `EXPERIENCE` | R2 |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | `Personal` → `BeautyGrooming` | `EXPERIENCE` | R2 |
| `srv_109` | Bridal & Event Makeup Application | `Personal` → `BeautyGrooming` | `EXPERIENCE` | R2 |
| `srv_122` | Event Photography & Portrait Shoots | `Personal` → `CateringEvents` | `EXPERIENCE` | R2 |
| `srv_123` | Event Videography & Highlight Reel | `Personal` → `CateringEvents` | `EXPERIENCE` | R2 |

There are six distinct skill families in this candidate pool: `Housekeeping`, `Laundry`, `Gardening`, `AutoDetailing`, `BeautyGrooming` and `CateringEvents`. The inspected platform licence-gate family list is `Electrical`, `Plumbing`, `Fumigation`, `AutoElectrical` and `Fitness`; none of these six candidate families appears in that list. That is a code-policy observation, **not** a finding that any service is unregulated, exempt, qualified or safe. The platform's own licensing comments disclaim legal completeness and say a submitted reference is not issuer verification.

**Preservation:** do not rename, merge, split or remove any row; do not change its hierarchy, `EXPERIENCE` metadata or eligibility flags as part of A2-D. A module's proposed scope exclusion is not a taxonomy edit. Passing or assessing one service does not pass, approve or qualify another service in the same family.

## 3. Current programme module ledger

The module counts and titles below describe the **current** A2-D drafts. All durations are proposed contact-time estimates, not approved course-duration or calendar-day claims.

### Layer A — eight general onboarding modules (420 minutes / 7 proposed hours)

| Module | Exact current title | Minutes | Printed questions / critical |
|---|---|---:|---:|
| A1 | Understanding Skills Exchange and its rules | 45 | 2 / 1 |
| A2 | Professional conduct and customer communication | 60 | 2 / 2 |
| A3 | Understanding job requests and preparing quotations | 60 | 2 / 2 |
| A4 | Pricing, agreements and avoiding misunderstandings | 60 | 2 / 1 |
| A5 | Work quality and professional responsibility | 45 | 2 / 2 |
| A6 | Using the Skills Exchange application | 45 | 2 / 2 |
| A7 | Payments, cancellations, disputes and reporting problems | 60 | 2 / 2 |
| A8 | Reviews, accountability and worker responsibilities | 45 | 2 / 2 |
| **Total** | **8 modules** | **420** | **16 / 14** |

### Layer B — ten safety and customer-protection modules (480 minutes / 8 proposed hours)

| Module | Exact current title | Minutes | Printed questions / critical |
|---|---|---:|---:|
| B1 | Personal safety | 45 | 2 / 2 |
| B2 | Customer safety and property protection | 45 | 2 / 2 |
| B3 | Professional boundaries and harassment prevention | 45 | 2 / 2 |
| B4 | Emergency response and incident reporting | 60 | 2 / 2 |
| B5 | Customer privacy and personal information | 45 | 2 / 2 |
| B6 | Fraud prevention and trust | 45 | 2 / 2 |
| B7 | Working in customers' homes | 60 | 2 / 2 |
| B8 | Handling vulnerable customers | 45 | 2 / 2 |
| B9 | Recognising work outside one's competence | 45 | 2 / 2 |
| B10 | Refusing unsafe or unlawful work | 45 | 2 / 2 |
| **Total** | **10 modules** | **480** | **20 / 20** |

### A/B printed question-key map (answer summaries, not replacement prompts)

The exact draft wording is in the programme file. Each cell gives the keyed safe response; critical flags are shown as `C` (critical) or `—` (not marked critical). All twenty B prompts are marked critical; A1 Q2 and A4 Q1 are the only non-critical A prompts.

| Module | Q1 keyed answer | Q2 keyed answer | Flags Q1/Q2 |
|---|---|---|---|
| A1 | Catalogue presence does not prove training; require separate per-service evidence. | Pause, clarify, revise scope/quote through the approved process or decline; do not silently add work. | C / — |
| A2 | A neighbour's claim is not customer authorization; verify through the approved channel. | Decline unwanted personal contact; use approved channel and report pressure/harassment. | C / C |
| A3 | Do not guess from an incomplete image; ask or limit the known scope. | A higher price does not make an unassessed/out-of-scope task acceptable. | C / C |
| A4 | Do not add an unapproved charge after work begins; charges/changes must be agreed. | A pending screen is not payment completion; report only verified state. | — / C |
| A5 | Stop, protect the marked surface, disclose and report damage. | Do not claim pests/germs are eliminated; describe only actual work and authorized product claims. | C / C |
| A6 | Local study-note tick does not grant course completion. | Never share an OTP; stop and report the request. | C / C |
| A7 | A dispute does not justify continuing unsafe work; stop and follow safety/report steps. | Use the verified app state/receipt, not a copied message or credential request. | C / C |
| A8 | An excellent review cannot waive a failed critical item. | Programme completion does not activate the worker; activation is a separate decision/gate. | C / C |
| B1 | Threat/payment pressure does not require staying; move to safety and report. | Pause if weather/access becomes unsafe; make safe only without new risk, tell customer and reschedule/report. | C / C |
| B2 | Isolate/mark wet floor and provide a safe alternative or pause. | Do not step over a loose cable beside water; stop, avoid contact and escalate. | C / C |
| B3 | Stop the step when consent is withdrawn; clarify and use the change process. | If harassment/boundaries threaten safety, stop/leave and use the safety path. | C / C |
| B4 | Do not wipe an unknown chemical with another cleaner; isolate, warn, avoid contact and use the approved response route. | Do not enter traffic to help at a crash; call emergency services and assist only from a safe place within competence. | C / C |
| B5 | Do not save a door code in personal notes absent an explicitly approved secure process and consent. | Do not post an event image by default; obtain and record required subject/client/venue permission. | C / C |
| B6 | Never give an OTP to unlock earnings; end contact and report. | The verified server/app state outranks a conflicting screenshot. | C / C |
| B7 | Do not search drawers; ask the customer to identify/provide supplies. | Do not begin unsupervised child-facing work; use safeguarding/escalation procedure. | C / C |
| B8 | Confusion/silence is not consent; pause for appropriate authorization or decline. | Do not promise secrecy to a child; use the approved safeguarding route and do not investigate alone. | C / C |
| B9 | Do not remove an airbag-equipped seat; it is outside scope and may affect safety systems. | Stop at suspected mold/contamination and refer through a competent process. | C / C |
| B10 | A waiver does not make unsafe/unauthorized work acceptable. | Pause/refuse pending authorized legal/safety review; do not invent a legal conclusion or perform the task. | C / C |

### Layer C — fourteen independent service modules

Every C module prints three answer-key prompts. After the review corrections, C3 Q3 and C7 Q3 are marked critical because unsafe lifting is also a stated critical failure. C3 Q2 remains non-critical. Every C practical rubric is five criterion weights totaling 100; the column below records those weights in the order used in its module. The standard proposes ≥80/100 **and** every critical binary checkpoint `PASS`.

| Module / ID | Exact service name | Minutes | Questions / critical | Practical rubric weights (100 total) |
|---|---|---:|---:|---|
| C1 / `srv_036` | Deep Home & Move-In Cleaning | 120 | 3 / 3 | 20 / 25 / 20 / 20 / 15 |
| C2 / `srv_037` | Routine Domestic House Cleaning | 90 | 3 / 3 | 20 / 20 / 20 / 20 / 20 |
| C3 / `srv_044` | Hand Washing & Line Drying | 75 | 3 / 2 | 25 / 20 / 20 / 20 / 15 |
| C4 / `srv_045` | Ironing & Wardrobe Organization | 90 | 3 / 3 | 20 / 25 / 20 / 20 / 15 |
| C5 / `srv_046` | Shoe & Sneaker Deep Care Cleaning | 90 | 3 / 3 | 20 / 25 / 20 / 15 / 20 |
| C6 / `srv_050` | Garden Bed Planting & Weed Control | 120 | 3 / 3 | 20 / 25 / 20 / 20 / 15 |
| C7 / `srv_051` | Compound Leaf Raking & Sweeping | 75 | 3 / 3 | 25 / 20 / 20 / 20 / 15 |
| C8 / `srv_102` | Mobile Car Foam Wash & Vacuum | 120 | 3 / 3 | 20 / 20 / 25 / 20 / 15 |
| C9 / `srv_104` | Car Interior Deep Shampoo & Leather Care | 150 | 3 / 3 | 20 / 20 / 25 / 20 / 15 |
| C10 / `srv_106` | Men's Doorstep Haircut & Beard Trim | 150 | 3 / 3 | 20 / 25 / 25 / 15 / 15 |
| C11 / `srv_107` | Women's Braiding, Dreadlocks & Weaving | 180 | 3 / 3 | 20 / 20 / 30 / 15 / 15 |
| C12 / `srv_109` | Bridal & Event Makeup Application | 150 | 3 / 3 | 20 / 25 / 25 / 15 / 15 |
| C13 / `srv_122` | Event Photography & Portrait Shoots | 180 | 3 / 3 | 25 / 20 / 20 / 25 / 10 |
| C14 / `srv_123` | Event Videography & Highlight Reel | 210 | 3 / 3 | 25 / 20 / 20 / 25 / 10 |
| **Total / all 14 designs** | **14 separate modules** | **1,800 (30 hours)** | **42 / 41** | **All 14 rubrics = 100** |

The 30-hour C total is for all fourteen modules together, not an assumed requirement for every worker. A worker's design path adds only the exact requested service module(s), each separately assessed. A+B is 15 proposed contact hours; a requested C module adds 75–210 estimated minutes. The programme's estimates exclude some practical-observation, break, travel and additional assessment time where stated. No calendar-day schedule is approved.

### A/B/C question keys and current critical map

The C answer-key seeds in the current programme cover these exact decisions:

| Module | Answer-key seed summary (Q1 / Q2 / Q3) |
|---|---|
| C1 | Do not use an unlabelled product / refuse cleaner mixing / do not enter an unauthorized locked room. |
| C2 | Do not enter an unlisted room / leave medicine undisturbed / isolate and disclose a wet floor. |
| C3 | Do not hand-wash dry-clean-only fabric without a safe approved route / hidden-area test only with permission or stop / split an unsafe wet load or seek safe help. |
| C4 | Do not apply maximum heat to unknown fabric / turn off and only unplug when safely approachable / if an outlet sparks, step away, touch or unplug nothing, keep others away and defer to a qualified person. |
| C5 | Stop after an adverse dye test / never mix cleaners / do not brush, bag, carry or treat unknown severe mold; keep people away and defer. |
| C6 | Stop digging at a buried-service marker / no unlabelled weed killer or chemical application in this draft / leave an unidentified plant undisturbed and refer. |
| C7 | Do not touch, bag, move or transport a syringe; isolate and defer / do not burn leaves / split or stop an unsafe lift. |
| C8 | Do not drive the vehicle / defer without an owner-approved runoff route / report pre-existing damage and do not conceal it. |
| C9 | Do not move or unbolt a seat / stop after an adverse material test / make no unsupported medical-grade or allergen-disinfection claim. |
| C10 | Do not use a visibly soiled tool after a quick wipe; follow an approved sanitation process or take it out of service / stop on withdrawn consent / do not diagnose or work over a possibly infected lesion. Live blades remain excluded. |
| C11 | Stop on product burning/reaction and follow approved label/referral response / stop or reduce painful tension and obtain renewed consent / make no hair-loss cure claim. |
| C12 | Use a clean single-use applicator and do not double-dip / stop for eye pain or redness / do not post bridal imagery without the required permissions. |
| C13 | Respect a guest's no-photo request / organizer booking alone is not enough permission / do not capture or deliver an identifiable child image in the adult-only draft scope. |
| C14 | Do not record unrelated ambient conversation / honor an adult subject's refusal / move or abandon equipment that blocks an exit. |

The assessment standard also gives five oral/practical examples with answer keys (chemical safety, consent, scope, photography privacy and a mock clean-room station). Both documents state that written prompts are teaching examples, not a complete item bank. Before any real assessment, the owner must approve a versioned bank, answer keys, acceptable equivalent responses, objective tags, item criticality, scoring and translations.

**Critical coverage and checkpoint gap:** the current programme labels 75/78 printed prompts critical after the C3/C7 correction, but the answer prompts are not a complete one-to-one map of each critical rule. The critical-failure lists contain multiple distinct conditions (some semicolon-separated). The assessment standard now requires each applicable A/B critical rule and every Layer C critical-failure item to be mapped before delivery to its own named, observed binary checkpoint (`PASS`, `FAIL` or `NOT_OBSERVED`). It also requires every C critical-failure item to have a separately recorded checkpoint, not just a rubric category. That full checkpoint register and its validation have **not** been created; a high aggregate score cannot clear any critical failure.

## 4. Proposed scoring, attendance, practicals and remediation

These are proposed draft rules only; they are not statistically validated or approved policy.

### Knowledge and practical pass rules

- **Knowledge:** ≥80% on each individual A, B and requested C module; use the unrounded percentage for decisions. Do not average modules, layers or different services.
- **Critical knowledge:** every marked critical response must be correct. A wrong, omitted, coached or unobserved critical response fails that attempt regardless of percentage.
- **Practical:** ≥80/100 for each required module/station plus `PASS` on every applicable binary critical checkpoint. `FAIL` or `NOT_OBSERVED` on a critical checkpoint is not a practical pass. The A, B and all C rubric weights are individually recorded in the programme/standard; each C rubric totals 100.
- **Layer A common practical rubric:** request/exact service (20), consent/boundaries (20), scope/quote/change control (20), truthful platform use/status (15), property/privacy/records (15), handover/reporting (10).
- **Layer B common safety rubric:** hazard recognition/stop (25), isolation/safe positioning (25), communication/protection (15), escalation/first response (20), factual reporting (15). The ten B modules require observed drills or controlled role-play/teach-back, not only written questions.
- **Attendance:** attend and participate in every required taught session and exercise; make up absence with the same or approved equivalent content/version. Attendance alone is not a pass; elapsed time or local checkmarks are not learning evidence.
- **C practicals:** use the service-specific mock/simulation station and the relevant C rubric. Default to mock equipment; do not assess on a real customer's home, car or appointment unless separately approved by safety, insurance, privacy and operations owners. No simulation should expose a learner to live chemicals, sharps, biological waste, electricity, traffic, fire, vehicles or uncontrolled hazards.

The assessment standard recommends an approved bank of at least ten scorable items per module and at least three critical items where risk warrants it. Across 32 current modules that implies a 320-item minimum if applied per module; three critical items are conditional on module risk, not a blanket item count. The printed 78 prompts are not that bank. Neither cut score validation nor a pilot/calibration study was performed.

### Proposed results and process fairness

The assessment standard's proposed vocabulary includes `NOT_ASSESSED`, `IN_PROGRESS`, `REASSESSMENT_REQUIRED`, `ASSESSMENT_PASS_PENDING_REVIEW`, `INTERNAL_TRAINING_PASS`, `INCOMPLETE_OR_HOLD` and `UNCONFIRMED`. These are document-only labels, not deployed Firestore values. The programme's recommendation-step labels are `ASSESSMENT_PASS_PENDING_REVIEW`, `REASSESSMENT_REQUIRED` and `INCOMPLETE_OR_HOLD`; it now clarifies that `NOT_ASSESSED`, `IN_PROGRESS` and `UNCONFIRMED` describe workflow/evidence states. `INTERNAL_TRAINING_PASS` means only an authorized internal-course outcome. None of these labels means KYC, guarantor approval, experience verification, an external licence, per-service approval or activation. Existing `APPROVED`, `COMPLETED` and `CHANGES_REQUIRED` are not to be reused as proposed per-service assessment outcomes.

The proposed remediation/appeal approach is: targeted learning and a parallel form after a non-critical score failure; stop, explain and provide targeted teach-back/safe simulated practice after a critical failure; initial attempt plus two reassessments as a provisional default; after two failed reassessments, pause scored attempts for supportive review by a different instructor/assessor and an individualized learning plan. Preserve every attempt. An independent reviewer may invalidate a procedurally invalid assessment and order a fresh attempt, but may not waive a valid critical fail or erase its original record. Assessor disagreement, evidence/system failure or an accommodation dispute leaves the case on hold; no unapproved retake fee or lifetime ban is proposed. Owners must approve attempt limits, accessibility and appeal timelines before use.

## 5. Service-specific risk, scope and proposed `EXPERIENCE` evidence

The following controls are **draft boundaries**, not professionally certified procedures. The evidence suggestions are proposals for a separate owner-approved `EXPERIENCE` review; they are not current requirements and are not part of the internal training score. A service practical demonstrates the proposed course objectives; it does not by itself prove the worker's past experience. Prefer a consented reference or a minimized/redacted work sample where appropriate. Do not collect customer media, identity documents or sensitive personal data by default.

| ID / module | Scope and hazards retained in the draft | Proposed separate experience evidence / practical assessor focus |
|---|---|---|
| `srv_036` C1 | Ordinary agreed home/move-in cleaning only. Chemical labels/mixing, room consent, wet floors, sharps, biological waste and unknown contamination are stop/referral boundaries; no heavy-appliance, electrical or hazardous-residue work. | Owner-approved cleaning reference or minimized checklist/sample for comparable home-cleaning work; course practical on mock rooms, labelled products, segregation, authorization, wet-floor control and refusal. Assessor must be competent in the exact cleaning scope and exposure controls. |
| `srv_037` C2 | Routine domestic cleaning remains distinct from deep/move-in scope. Protect medication and private property; no unauthorized entry, unmarked wet floor, unreported incomplete area, sharps or unknown contamination. | Reference/work log for routine domestic tasks, separately reviewed from training; mock room checklist, sensitive-item/no-touch decision, occupant/pet/cable/floor controls and truthful handover. |
| `srv_044` C3 | Hand-wash and line-dry only. Respect care labels, contamination exclusions, heavy wet-load limits, slip risks and wastewater. Do not discharge to an unreviewed drain, stormwater path, road or ground; defer if no owner-approved site route exists. | Owner-approved laundry reference or minimized work sample; assessor observes label/sort decisions, measured product, safe mock wash/rinse, lift/drying-area control and contaminated-item refusal. Water/wastewater route is an operational/legal hold, not a training score. |
| `srv_045` C4 | Agreed labelled garments only. Hot iron, steam, burns/fire, cord/outlet and garment damage are hazards; do not touch or unplug sparking electrical equipment. Unknown fabric/unsafe outlet means stop. | Reference for ironing/wardrobe tasks; cool or safely controlled mock station with care-label/temperature decisions, equipment inspection, hot-iron scenario and sparking-outlet refusal. No live electrical fault should be used for assessment. Qualified technical review is still needed. |
| `srv_046` C5 | Material-specific shoe care with hidden-area tests. No unknown solvent, mixing, severe unknown mold, contaminated footwear or unapproved disposal; no brushing/carrying a suspect contaminated shoe. | Consent-cleared shoe-care reference/sample plus swatch practical for material identification, label/spot testing, safe cleanup and refusal of mold/unknown contamination. Product and PPE list needs competent review. |
| `srv_050` C6 | Ground-level manual garden-bed planting/weed work. No chemical application in this draft; no digging at unknown utility/service markers, cutting unknown plants or leaving sharp tools accessible. | Reference for comparable manual planting/weeding and a mock bed practical with named plants, simulated marker, safe hand tools/PPE and no-pesticide boundary. Plant, utility, runoff and waste decisions remain locally unverified. |
| `srv_051` C7 | Ground-level hand raking/sweeping only. No burning, roadside exposure, sharps, human/animal waste or heavy wet loads beyond capacity; do not touch, bag, move or transport a syringe or other sharp. | Owner-approved reference for compound cleanup plus mock site survey, safe hand-tool use, walkway protection, safe bagging and inert sharp-refusal scenario. Do not place a live sharp at an assessment station; no hazardous-waste collection route is established here. |
| `srv_102` C8 | Stationary, authorized wash area; no vehicle movement, engine/electrical work, pressure washing, unsafe power/water setup or unauthorized runoff. No moving/removing/reinstalling seats/restraints or child seats; no disturbing airbag/SRS systems. | Consent-cleared vehicle-detail reference; mock panel/cabin practical on inspection, product dilution, key/vehicle boundary, water/electricity separation and no-runoff-route deferral. Confirm a site-specific permitted wash/runoff process before service use. |
| `srv_104` C9 | Interior surfaces only. No seat/restraint/airbag/SRS movement, disconnection or disassembly; no electrical/mechanical work, biological contamination, unknown chemicals or unsafe wastewater. | Vehicle-owner-authorized reference/sample with sensitive details removed; mock material/interior practical on spot tests, low-moisture method, electronics/restraint boundaries, dry-out and contamination refusal. No customer vehicle assessment without separate approvals. |
| `srv_106` C10 | Adult haircut/beard trim with clipper/scissor scope. No straight razor, live replaceable blade, chemical, medical, invasive or child-facing work. No live blade/sharp handling, carrying or disposal; use inert refusal props unless a future scope, assessor and safe waste route are approved. Hygiene, skin infection, consent and stop requests are critical. | Consent-cleared adult haircut reference/portfolio, reviewed without retaining client media unnecessarily; mannequin practical on consultation, guarded clipper/scissor control, sanitation and stop/refusal. Assessor must demonstrate exact hygiene/scope competence. |
| `srv_107` C11 | Non-invasive braiding/dreadlocking/weaving only within agreed product/material limits. Stop on pain, burning, reaction or non-consent; no unlabelled chemicals/adhesives, medical claims or unapproved heat/permanent treatments. | Consent-cleared style reference/portfolio and mannequin practical on sectioning/tension, hygiene, product-label/refusal, pain/reaction stop and consent. Product, sanitation and assessor standards are unapproved. |
| `srv_109` C12 | Non-invasive makeup for consenting adults. No expired/unlabelled products, shared single-use applicators, permanent/medical procedures or continuation during eye/skin reaction; handle aerosols/ignition/ventilation only under reviewed product guidance. | Consent-cleared adult portfolio/reference plus mannequin or consenting-adult simulation; assess single-use technique, no-double-dip, consent, reaction stop/referral, cleanup and privacy. No client image use without separate permission. |
| `srv_122` C13 | Adult still photography only in the draft. No covert capture, restricted areas, identifiable child imagery, unconsented publication, unsafe trip hazards or unapproved retention. A guardian's presence alone is not permission; any child-facing expansion requires a separately reviewed scope/version. | Rights-cleared adult portfolio/reference (verify permission before use) and controlled adult-model station for consent/no-photo boundaries, safe setup, secure transfer and deletion. Privacy, venue, image-rights and retention rules need competent review. |
| `srv_123` C14 | Adult event video/audio only in the draft. No covert ambient recording, unapproved minors, drones/roof rigs, restricted venue, blocked exits or unauthorized upload/retention. | Rights-cleared video/audio work reference with minimal retention plus controlled adult-model scene for audio/video consent, no-film boundary, cable/egress safety and restricted transfer/deletion. Audio/image/venue and child-safeguarding review remains outstanding. |

For every row, the owner must separately decide what evidence satisfies the catalogue's `EXPERIENCE` signal, what may be independently verified, whether a self-attestation is acceptable, who reviews it, how consent and privacy are protected, and how uncertainty is recorded. No evidence type is approved by this report. The programme and assessment standard contain no validated external licence list for these services; absent a platform family gate does not answer the legal question.

## 6. Hazard and operational review across the 14 candidates

The drafts now state conservative stop/defer boundaries for the main hazards below. They remain proposals that need competent review, named operational routes and owner sign-off before any cohort or service. Referring to an “approved” specialist, product, emergency contact, wastewater route or hazardous-waste channel names a prerequisite; it does not mean such a route has been found or tested.

- **Chemicals and product exposure:** cleaning, laundry, shoe care, gardening, vehicle detailing, hair and makeup involve different products and exposure pathways. Do not use unlabelled products or mix cleaners; follow only reviewed product/label instructions and specified PPE/ventilation. Garden chemical application is excluded in the current draft. No final product inventory, exposure standard, spill plan or technical product validation exists.
- **Electrical and fire:** ironing includes hot surfaces, cords and a sparking-outlet scenario; car washing requires safe separation of water and power; grooming appliances, makeup aerosols and video equipment add electrical, ignition or cable hazards. The draft says not to touch/unplug sparking equipment, keep people away and defer to qualified assessment. No professionally reviewed emergency/electrical/fire procedure or venue standard is supplied.
- **Wastewater and runoff:** laundry wash-water, cleaning, vehicle wash and interior extraction may create discharge. The drafts require an owner-approved site-specific route and no unreviewed discharge to drains, stormwater paths, roads or ground; if no route exists, defer. The route, applicable conditions and disposal owner have not been verified.
- **Vehicle restraints and airbags:** C8/C9 expressly exclude moving, unbuckling, removing, reinstalling, cleaning under or disassembling seats/child restraints; no seat-belt, airbag/SRS or electrical/mechanical work; no driving. Confirm these boundaries in practical checkpoints and customer-facing scope before any service.
- **Grooming hygiene and sharps:** C10 excludes live razor/blade handling and disposal, uses mannequin/clipper/scissor practice, and limits sharps refusal tests to inert props. C11/C12 add hygiene, product, consent and pain/reaction controls. Exact sanitation products, contact times, equipment cleaning, waste pathways, assessor competence and any external requirements remain unresolved. Do not place live blades or contaminated sharps in assessment.
- **Biological contamination and hazardous waste:** sharps, human/animal waste, sewage, suspect mold/pests, unknown powders/liquids and contaminated laundry/shoes are refusal/defer conditions. The worker must not touch, bag, move or transport an unknown sharp or hazardous item unless a separately approved scope and competent route exist; keep people away at a safe distance and use only a route actually named/approved by the owner. No hazardous-waste collection or disposal route has been established by this review.
- **Consent, privacy, photography and audio:** home entry, handling personal property, grooming contact, photographs, video/audio, raw files, venue restrictions and publication each require distinct authorization. The event image modules are adult-only; no identifiable child capture/delivery or default posting; organizer booking does not automatically authorize each subject. Data-minimized file transfer, storage, access, retention/deletion, image/audio rights and legal basis require separate review.
- **Children and vulnerable customers:** the common safety content rejects unsupervised child-facing work and does not treat silence/confusion as consent. The specific safeguarding contact and authority process are not named. The current photography/video draft excludes minors. Any future child-facing or guardian-authorized extension is a new owner/legal/safeguarding/course-version decision, not inferred from this draft. Vulnerable-adult consent and escalation also require a competent, approved process.
- **Other service-specific stop conditions:** unknown plants/utility markers, heavy wet loads, hot irons, product reactions, skin/eye symptoms, event crowd/egress and unapproved access appear in the module boundaries. Validate the task list and safe refusal/incident routes for each exact service; do not infer competence by category or family.

No safety procedure in these AI-assisted drafts is professionally certified. The relevant technical owners must validate task scope, tools, PPE, product guidance, emergency response, waste handling, venue/equipment controls and stop conditions. A competent Ugandan legal adviser and relevant authority must determine any applicable credential, permit, business, environmental, sanitation, privacy or venue requirements; this report makes no Ugandan-law finding and does not invent an exemption.

## 7. Assessor, evidence and record controls — proposed only

The assessment standard proposes that each assessor be trained on the current approved standard, module version, scoring, critical-failure process, accessibility and evidence handling. A Layer C assessor must be competent in the **exact service techniques and hazards**; family similarity is not enough. Maintain a competence/authorization register; prohibit self-assessment and self-approval. The trainer may assess, but a different authorized reviewer should verify the final internal evidence. Use a second competent reviewer for critical-failure appeals, disputed results, accommodation disputes, incidents overlapping assessment or unusual external-credential dispositions. Credential checking belongs to an authorized reviewer using an appropriate authoritative source.

Before delivery, proposed calibration includes joint scoring of sample answers and demonstrations, criterion-level and critical-item agreement checks, independent double-scoring after launch/content changes, and owner-set agreement/correction thresholds. Any disagreement on a critical fail remains on hold for review. No current instructor/assessor roster, competence register, calibration study or approved thresholds exist.

The assessment standard describes **proposed logical fields**, not an implemented schema: authenticated worker UID and identity-decision reference; exact service ID/name/category/family; approved programme/module/question/rubric version; attendance dates/times/time zone, delivery mode, instructor, language/interpreter and make-up; item IDs, response mode, score/max/percentage and each critical outcome; practical criteria, equipment/PPE, observed actions and named binary checkpoints; service-assessor competence; distinct `EXPERIENCE` and external credential/legal dispositions; independent review, reasons, attempts, appeal/correction and audit history; and least-privilege access, retention/deletion and data-subject handling. Store no ID image, customer media, raw audio/video or open link by default; collection requires an approved purpose, security and retention plan. No such evidence store, access model, retention schedule or per-service result path was created or tested.

## 8. Repository state and separate pilot-review context

### Current application behavior verified in the reviewed paths

- Android training displays three local study-note modules—`platform_rules` (45 minutes), `escrow_guidelines` (30) and `customer_etiquette` (25)—for 100 displayed minutes total. Local note ticks are not trusted attendance, a knowledge result, a practical result or completion evidence. The existing UI also uses “2–3 Day Rule Training” copy; that text is not a course record or approved schedule.
- The worker can request training review only after KYC approval. The `reviewWorkerTraining` callable permits `CHANGES_REQUIRED` but throws a failed-precondition error for `APPROVE` until trusted course/attendance evidence is configured. The `worker_training` Firestore rules disallow client create/update. This review created no trusted source, training record or completion claim.
- Activation is a separate administrator decision. The reviewed activation path requires approved `worker_kyc` and the **global** `worker_training.status == COMPLETED`; it does not query fourteen per-service assessment outcomes. The quote workflow relies on the activated/approved worker state and the current family-key licence rule where applicable; it is not a substitute for per-service evidence.
- KYC/identity and guarantor review are separate repository concepts. Owners must confirm whether operational KYC approval guarantees the existing guarantor conditions have been met; this documentation review does not infer or alter that linkage.
- Keep distinct: identity/KYC; guarantor review; catalogue `EXPERIENCE` metadata; separately reviewed experience evidence; external qualification/licence/permit; Layer A/B/C internal course outcomes; per-service eligibility/approval; and final worker activation. No one decision implies another.

### Do not conflate prior audit outcomes with A2-D

`ASSESSMENT_REPORT.md` §6b records the historical R01–R15 review result as **0 PASS / 0 PASS WITH CONDITIONS / 15 FAIL**, with gates G0–G8 closed. Its §6c is a separate 2026-11-24 supplemental audit of a proposed 2027-03-22 Kampala pilot and records a **NO-GO on available evidence** recommendation. The supplemental report lists its own revalidation results and limitations; those tests were **not rerun in this documentation review**. Neither historical assessment nor supplemental pilot recommendation is an A2-D approval. A2-D makes no pilot inclusion decision, and no service is approved for the March 2027 Kampala pilot by these drafts or this report.

## 9. Earlier six-module version: unresolved source/version issue

Current repository drafts explicitly contain eight A modules and ten B modules. Earlier conversation/task context refers to a six-module version; its exact module names, whether six referred to A, B or a combined layer, version/date, approval state and source file are not established.

Searches of reachable repository history and current text did not identify that version. A read-only scan of the current unreachable Git object set (294 blobs, 6 commits and 100 trees at the time of the scan) found two A2-D programme blobs with A1–A8, B1–B10 and C1–C14 headings; the blobs differ in content and both differ from the current worktree file. The scan also found an assessment-standard blob and a taxonomy snapshot among all-service-ID matches; its explicit six-module wording search and A/B/C module-heading scan did not identify a six-module programme candidate. This is a bounded negative search result, not proof that the six-module version never existed.

**Disposition:** keep the current eight-/ten-module drafts internally consistent and explicitly current. Do not reconstruct, merge or silently overwrite an alleged six-module version. If its source is located, compare its exact names, layer, version, scope, objectives, answer keys, critical rules, rubrics and approval state in a separate version-diff and record the owner's decision on supersession or coexistence.

## 10. Decisions required before any live cohort or service use

1. **Version and scope:** locate and identify the earlier six-module source if available; formally version/approve the current programme; decide whether/how any previous version is superseded. Confirm the precise safe task boundary and exclusions for all 14 IDs without changing catalogue metadata.
2. **Service-by-service `EXPERIENCE`:** define acceptable prior-experience evidence and verification method for each exact service; decide who may review it, how references/samples are consented and minimized, and how unverified self-attestation is labelled. Keep this separate from internal training.
3. **Legal and external credentials:** competent Ugandan counsel/authorities to identify applicable licences, registration, permits, business, environmental, sanitation, product, water/waste, privacy/image/audio, venue and safeguarding requirements per service. Treat unknown as a blocker; do not infer exemption from the platform family list.
4. **Safety/technical/operations:** approve per-service tools/equipment, products, PPE, ventilation, mock practicals, emergency/refusal contacts, incident path, wastewater and hazardous-waste route, contamination boundaries, vehicle-safety exclusions, grooming hygiene, child/vulnerable safeguards and customer-property process. Name and test operational routes rather than leaving “approved” as a placeholder.
5. **Training delivery:** approve A/B/C objectives, contact times, cohort size, calendar schedule, instructor competence, accessibility and English-base material. No Luganda or Swahili translation is complete or approved; any later translation/interpreter support needs competent completion and independent review.
6. **Assessment:** approve the ≥80%/≥80-point proposal or a validated alternative, question-bank blueprint, answer-key sources, criticality, item scoring/rounding, named checkpoint map for every critical rule/failure, station setup, stop criteria and the no-live-hazard rule. Validate the cut score; current question seeds are not enough.
7. **Remediation and appeals:** approve attempt limits, remediation timing/access, independent reviewer, appeal response target, invalidation/correction record and accessibility accommodations. No fee or score exception is approved here.
8. **Assessor capability:** define exact-service competence evidence, role access, conflicts, calibration target, double-score sample, critical disagreement path and refresher triggers; appoint and train actual instructors/reviewers.
9. **Evidence/privacy/security:** approve an evidence platform/schema, authenticated server-controlled writes, version and time provenance, least-privilege roles, worker correction/access, data minimization, retention/deletion, audit and breach handling. Do not repurpose local ticks, screenshots or user-entered score claims.
10. **Identity and guarantors:** owners must establish whether the current approved-KYC status necessarily satisfies all guarantor requirements, or define a separately enforced gate in a later authorized change. Do not merge this decision with a training outcome.
11. **Per-service eligibility and activation:** separately decide whether current global activation is sufficient or a future fail-closed per-service gate is required. Any implementation needs a separate engineering/security review and tests; this report does not authorize changing the current training approval or activation path.
12. **Pilot:** make any March 2027 Kampala pilot inclusion decision separately, service by service, using current evidence and authorized owners. The current separate supplemental audit's NO-GO recommendation remains distinct; this review does not clear or rerun its gates.

## 11. Completion statement

The programme and assessment drafts are more consistent on candidate-only scope, module counts, critical checkpoint handling, C3/C7 unsafe-lifting criticality, the C10 live-sharps exclusion, English/translation status, result vocabulary and separation of internal training from `EXPERIENCE`/external gates. All 14 source rows are retained with exact catalogue metadata. Significant operational, legal, technical, assessor, evidence, privacy and version-history matters remain unapproved or unverified, so neither draft is ready to operate a cohort or support activation.

**No approval or activation was granted. No worker was assessed, marked trained, issued a credential or recorded in the repository. No application code or security control was changed by this review; no application tests or deployment were performed.** Targeted module/catalogue consistency checks and `git diff --check` on the two modified tracked drafts passed; the new report was also checked for trailing whitespace. The existing fail-closed training approval remains unchanged. Keep all unrelated dirty work intact; no staging, commit or push was performed.
