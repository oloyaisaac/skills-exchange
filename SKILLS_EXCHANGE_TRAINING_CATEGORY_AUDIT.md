# Skills Exchange Training Category Audit

**Audit date:** 2026-11-24  |  **Branch:** `arena/15535ed2-skills-exchange`  |  **Audit mode:** repository-grounded, read-only

## Executive summary

The authoritative in-app catalogue is `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt`. It contains 125 service records, 5 canonical main categories and 22 skill families. This report reproduces every original service ID and name, records its current catalogue eligibility/qualification metadata and existing platform family-level licence signal, and assigns a **proposed** inherent service-risk tier with recommended training/evidence controls and Kampala-pilot disposition. The taxonomy has no business-approved risk tiers or service-specific training curriculum; every risk label, training control and pilot status below is an audit recommendation, not a repository fact or activation decision.

**Recommendation:** consider a very small, appointment-based Kampala pilot only from the 14 explicitly marked `P0` low/moderate-risk services, after named business/legal/safety owners approve a service scope and safe, observable training/assessment programme. Do not include regulated/high-consequence services, work at height, structural work, toxic treatment, safety-critical vehicle repair, work involving unaccompanied children, or water-entry/in-confined-space work in that first cohort. `P0` means *candidate for an independently approved pilot*, not currently eligible, licensed, trained, approved or activated. The report does not open any gate.

**A2-B remains fail-closed:** no approved service-specific curriculum, trusted training/attendance evidence, practical assessment standard or completion authority was found in the reviewed repository. The report does not approve the draft programme or assert that a training completion record exists. Existing KYC, training and activation gates remain unchanged.

## 1. Scope, method and evidence labels

- **Repository fact** means directly represented in the inspected source or code path. **Recommendation** means a proposed control/risk/pilot decision in this audit. **Decision needed** means an owner must resolve policy or legal scope before the training specification is approved.
- Risk is an **inherent task-hazard triage** from catalogue names and likely task context. The repository contains no incident-rate, exposure, severity, risk-assessment or service-specific training data to quantify likelihood or residual risk. A service could move tier when its scope, location, tools, customer age, access method or work method is constrained; use the more protective tier until that scope is approved.
- This was a code/repository review, not a legal opinion, regulator consultation, credential-issuer verification, safety inspection, or validation of linked video content. No external legal requirements are asserted. Where law or licensing is discussed, the report distinguishes the platform’s code policy from a determination by a competent local adviser or issuing authority.
- The 125 entries were parsed from the catalogue source and checked for contiguous unique IDs `srv_001`–`srv_125`, five category labels, 22 family labels and explicit `true/true` eligibility flags. Risk and training labels were applied after extraction; they do not come from source data or tests.

## 2. Authoritative catalogue and current app signals

### Catalogue source and hierarchy

- **Source of truth in the reviewed app:** `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` (`ServiceTaxonomyItem` and `ServiceTaxonomyCatalog`). No separate Firestore category/service catalogue was found in the reviewed rules, app, or Functions paths. Treat that as a repository search finding, not proof that no external operational catalogue exists.
- The catalogue hierarchy is **main category → `skillFamily` → service**. In these sources, “subcategory” is not a separate stored entity; the lower-level grouping is named `skillFamily` (for example `Construction → Electrical → Domestic Electrical Wiring`). Preserve these spellings; do not create a new category name from a family or legacy alias.
- `ServiceCatalogPicker.kt` displays the five main categories and the item name, family and `qualExpected` label. It lets a worker select one primary service and up to two additional related/compatible services. The repository validates the selected skill set before persisting it on the authenticated worker’s own profile. Legacy labels such as `Mechanic` are compatibility aliases, not catalogue categories or additional services.
- The picker’s catalogue-entry eligibility flags are `primaryEligible` and `additionalEligible`. All 125 explicit records have both set to `true`; no disabled item was found. This expresses picker/metadata eligibility only. It is **not** a pilot whitelist, worker competence finding, licence, KYC decision or permission to quote/perform work.

### Main categories and all 22 skill families

| Main category (services) | Skill families (service count) |
|---|---|
| `Construction` (35) | `Electrical` (7), `Plumbing` (7), `Carpentry` (7), `Masonry` (7), `Metalwork` (5), `Painting` (2) |
| `Cleaning` (25) | `Housekeeping` (9), `Laundry` (4), `Gardening` (6), `Fumigation` (6) |
| `Technology` (25) | `Computing` (9), `MobileRepair` (5), `AudioVisual` (5), `ApplianceRepair` (6) |
| `Automotive` (20) | `VehicleRepair` (7), `AutoElectrical` (5), `BodaService` (4), `AutoDetailing` (4) |
| `Personal` (20) | `BeautyGrooming` (5), `Tutoring` (7), `CateringEvents` (6), `Fitness` (2) |

**Totals:** 125 services; 5 main categories; 22 category/family pairs and 22 unique skill-family labels; 33 catalogue `CERTIFICATE` signals and 92 `EXPERIENCE` signals.

### Qualification, eligibility, identity, training and activation signals (repository facts)

- Each catalogue item explicitly carries `qualExpected` as `CERTIFICATE` or `EXPERIENCE` (the data-class default `CERTIFICATE_OR_EXPERIENCE` is not used by these 125 explicit rows). The picker renders “Qualification: …”; the field is **not** an evidence-verification, licence, job-eligibility or training gate. A certificate label is not proof that a statute requires one; an experience label is not proof that experience was checked.
- The service picker validates a primary selection and at most two additional selections. The item flags are all true, but worker skills are profile/catalogue metadata and do not themselves attest competence. The current catalogue tests check reachability/validation and counts, not risk, competence, qualification authenticity, licensing completeness or pilot approval.
- The reviewed worker profile/KYC paths hold identity and worker-training state separately. Server quote/activation paths check approved identity and activation; the activation callable requires approved KYC and `worker_training.status == COMPLETED`. Quote policy also checks an approved, matching, unexpired licence record for the platform’s regulated **family keys**. These are global application gates, not evidence that every service-specific training/qualification decision has been made.
- Existing training UI lists `platform_rules` (45 minutes), `escrow_guidelines` (30 minutes) and `customer_etiquette` (25 minutes; description mentions doorstep safety/emergency protocols). The UI text also describes a 2–3-day programme. These descriptions and video URLs do not establish a reviewed service curriculum, valid attendance, a safety-critical knowledge assessment, a practical demonstration standard or an approved completion decision.
- In the reviewed source, training records are client-unwritable in Firestore. A worker can request review; an operator may return `CHANGES_REQUIRED`, but the server explicitly refuses `APPROVE` until a trusted course/attendance evidence source is configured. Activation then requires server-confirmed `COMPLETED`. Do not mark this report or the draft programme as training evidence or approval.

### Existing platform licence policy — code fact, not a statement of Ugandan law

`functions/src/tradeLicensing.ts`, `TradeLicensing.kt` and `firestore.rules` duplicate a platform quote-gate list and the repository has a parity-check script. The five family keys are **`Electrical`, `Plumbing`, `Fumigation`, `AutoElectrical`, and `Fitness`**. The code comments explicitly describe this as a platform minimum, **not legal completeness**. The quote gate uses the job’s family/category string, not the individual `srv_...` ID or `qualExpected`. The platform records a licence reference and a reviewer decides it; the code says it is not checked against the issuing authority. Thus “gate” in the register means only that the current platform policy has a matching family-key quote gate. “No gate” means no such key was found; it does not mean a service is legally unregulated or safe.

| Family | Existing platform quote-gate signal | Audit note |
|---|---|---|
| `ApplianceRepair` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. Includes refrigerant/re-gassing entries `srv_079` and `srv_082`; gap candidate. |
| `AudioVisual` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `AutoDetailing` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `AutoElectrical` | Yes | Platform-minimum gate only; legal scope/completeness unverified. Includes car A/C refrigerant service `srv_095`; confirm this family gate’s exact scope. |
| `BeautyGrooming` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `BodaService` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Carpentry` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `CateringEvents` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Computing` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. Includes ATS entry `srv_085`; likely taxonomy/scope mismatch to review. |
| `Electrical` | Yes | Platform-minimum gate only; legal scope/completeness unverified. |
| `Fitness` | Yes | Platform-minimum gate only; legal scope/completeness unverified. The family-level gate covers both `srv_124` and `srv_125`; legal/business scope is unverified. |
| `Fumigation` | Yes | Platform-minimum gate only; legal scope/completeness unverified. |
| `Gardening` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Housekeeping` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Laundry` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Masonry` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Metalwork` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `MobileRepair` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Painting` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `Plumbing` | Yes | Platform-minimum gate only; legal scope/completeness unverified. |
| `Tutoring` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |
| `VehicleRepair` | No matching family key | No family-key gate in the reviewed list; confirm coverage and scope before launch. |

**Mapping risks to resolve, not silently edit:** (1) `srv_085 Generator Automatic Transfer Switch (ATS)` is assigned to `Computing`, while its name implies electrical switching; the reviewed family-key gate therefore does not match `Electrical`. (2) `srv_079 Refrigerator Compressor & Gas Refill` and `srv_082 Air Conditioner Servicing & Re-Gassing` are in `ApplianceRepair`, not one of the gated family keys. (3) `srv_095 Car Air Conditioning Gas & Leak Fix` is under gated `AutoElectrical`; the platform list does not thereby prove the right legal/safety scope. (4) A family-level gate applies to every job carrying that key, including tasks with quite different hazards (for example `Fitness` covers personal exercise and yoga). Validate service-ID-to-job-family mapping, boundaries and lawful requirements with accountable owners before policy changes.

## 3. Proposed four-level service risk model and training/evidence controls

These four labels are proposed for the training specification only. They are not present in the repository, are not legal classifications and are not estimates of incident probability.

| Proposed tier | Inherent consequence screen | Minimum recommended service-level onboarding, safety/specialist preparation, practical demonstration and qualification/identity/experience checks |
|---|---|---|
| **R1 — lower** | Routine work with comparatively limited inherent hazard; ordinary home/customer/property risks remain. | Complete common onboarding (scope, consent, pricing, boundaries, privacy, access/check-in, stop-work, incident/complaint escalation, payment/dispute process and emergency contacts). Add the task’s basic safe sequence, hygiene and PPE. Observe one representative routine task against a written service checklist. Confirm the worker’s approved identity/KYC under existing gates; for `EXPERIENCE`, inspect a work sample or one reference if adopted; for `CERTIFICATE`, decide whether relevant documentary evidence is a business condition and how it is checked. Do not invent a statutory credential. |
| **R2 — moderate** | Tools, heat, chemicals, lifting, property/data access or customer contact can foreseeably cause meaningful injury, loss or damage if mishandled. | Common onboarding plus a service-specific hazard briefing and stop-work conditions; teach safe tools/materials, consent/property protection, product labels, cleanup and incident response for the listed task. Observe a controlled representative demonstration with equipment/PPE. Verify claimed/app-required qualification evidence when the business decides it is appropriate, or collect a work sample/one relevant reference; check ID/name consistency through approved KYC, and avoid collecting extra personal data without a defined purpose. |
| **R3 — high** | Serious harm/property loss is plausible through heights, powered equipment, electricity-adjacent work, vehicle systems, food hygiene, child access, intimate contact or significant data/security access. | Common onboarding plus specialist instruction for the service’s hazards, boundaries, PPE, risk assessment and emergency/stop-work response. Require an independently observed controlled practical demonstration before matching to the exact service scope; repeat/refresh rules need owner approval. Check applicable qualifications and platform-family licence status, but do not treat either as legal completeness. Recommended: two relevant work references or equivalent documented work history, consistent identity/contact review and a supervised initial job/quality review. Child/minor-facing work additionally needs a safeguarding policy, visible-session/guardian rules and lawful screening decisions before any pilot. |
| **R4 — critical / very high** | A single foreseeable error can create potentially catastrophic or life-changing harm: live/high-energy work, structural failure, toxic exposure, confined-space/roof/height/fall hazards, critical vehicle systems, high-voltage equipment or drowning. | No ordinary self-serve onboarding is adequate. Keep out of the limited pilot. Before any future launch: approved scope and exclusions, qualified specialist-led course, documented site/task risk review, independently assessed practical test in a controlled setting, competent supervision, emergency/rescue and stop-work plan, and review of appropriate permits/insurance/controls with legal/safety owners. Recommended credential/reference checks should be independently verified where feasible and lawful; verify any legal licence requirement with the competent authority/adviser, not this taxonomy. |

**Common onboarding content to specify (recommendation):** explain who the worker may contact and how to pause/decline unsafe work; task scope and exclusions; informed customer consent and changes/quotes; household/property access, valuables, keys and privacy; customer/worker respect and harassment reporting; safe tools, chemical labels and PPE where applicable; first-response/emergency contact steps without pretending to teach first aid in a generic module; incident, near-miss and complaint reporting; payments/escrow/disputes; child/vulnerable-person safeguarding where relevant; and a documented service-specific checklist. Specify accessible language, delivery, knowledge checks, refresh/retraining and records only after an accountable owner approves them.

**Qualification and screening guardrails:** use the catalogue `CERTIFICATE`/`EXPERIENCE` values only as prompts for a future policy, never as a legal decision. Define acceptable credential types, service scope, authenticity and expiry rules with a competent owner; define alternative evidence for experienced workers; keep identity verification separate from competence; use data minimization/consent/retention; and do not introduce criminal-record/background screening unless counsel/appropriate authority confirms lawful basis, availability, relevance and process. The “one/two references” and practical-check recommendations above are proposed controls, not existing repository requirements.

## 4. Full service-by-service catalogue, risk and recommendation register

**How to read the current-signal column:** `CERT` = source field `qualExpected == CERTIFICATE`; `EXP` = `EXPERIENCE`; `P✓/A✓` = this source record explicitly allows primary/additional selection; `family gate` = exact `skillFamily` is one of the five current platform quote-gate keys. It does not assert a statutory licence. The proposed tier supplies the shared control/check bundle above; the next column specifies the service-specific specialist-training and observable demonstration/check focus.

**Pilot tags:** `P0` = named first-cohort candidate only after the entry conditions in §5; `P1` = not in the initial cohort, possible later consideration after P0 learning and controls; `HOLD` = exclude from this limited pilot pending specialist, safeguarding, taxonomy or legal/safety scope resolution. A tag never grants app access.

### Construction (35 services)

#### Electrical (7)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_001` | Domestic Electrical Wiring | CERT · P✓/A✓ · family gate | **R4** | Mock isolation, prove-dead/test-before-touch and re-energization sign-off; no live customer demo. | **HOLD** |
| `srv_002` | Solar Panel Installation & Maintenance | CERT · P✓/A✓ · family gate | **R4** | DC/AC isolation, roof access, battery/fire precautions; demonstrate on a mock array with fall controls. | **HOLD** |
| `srv_003` | Generator Servicing & Repair | CERT · P✓/A✓ · family gate | **R4** | Fuel/electrical isolation, exhaust/CO, hot surfaces and load testing; demonstrate on a guarded mock unit. | **HOLD** |
| `srv_004` | Inverter & Battery Backup Setup | CERT · P✓/A✓ · family gate | **R4** | High-current DC, battery chemistry/ventilation and polarity; demonstrate sizing, isolation and safe test. | **HOLD** |
| `srv_005` | Circuit Breaker & Distribution Board Repair | CERT · P✓/A✓ · family gate | **R4** | Panel isolation, arc/short-circuit exposure and torque/cover control; use a dead training board only. | **HOLD** |
| `srv_006` | Security Lighting & Floodlights Setup | EXP · P✓/A✓ · family gate | **R3** | Outdoor circuits, ladder/weather and isolation; demonstrate safe mounting and test on a mock wall. | **HOLD** |
| `srv_007` | CCTV Camera & Alarm Wiring | CERT · P✓/A✓ · family gate | **R3** | Low-voltage vs mains boundaries, ladder and privacy/security placement; demonstrate test/labelled mock wiring. | **HOLD** |

#### Plumbing (7)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_008` | Pipe Leak & Burst Repair | EXP · P✓/A✓ · family gate | **R2** | Isolate water, contain leaks, protect property and pressure-test; observe a controlled mock repair. | **P1** |
| `srv_009` | Drain Unblocking & Sewer Clearing | EXP · P✓/A✓ · family gate | **R3** | Sewage/biohazard PPE, splash control and no confined-space entry; demonstrate safe external clearing only. | **HOLD** |
| `srv_010` | Water Heater & Geyser Installation | CERT · P✓/A✓ · family gate | **R4** | Hot-water pressure plus electrical/gas interfaces; mock install, isolation and leak/temperature checks. | **HOLD** |
| `srv_011` | Overhead Water Tank & Pump Fitting | EXP · P✓/A✓ · family gate | **R4** | Lifting/anchoring and fall hazards; plan a ground-level mock, prove load restraint; no unprotected climbing. | **HOLD** |
| `srv_012` | Toilet, Sink & Shower Fixture Fitting | EXP · P✓/A✓ · family gate | **R2** | Water shut-off, sealant, sanitation and leak test; demonstrate fixture replacement on a mock assembly. | **P1** |
| `srv_013` | Borehole & Submersible Pump Maintenance | CERT · P✓/A✓ · family gate | **R3** | Pump lifting, electrical isolation and source contamination; demonstrate lockout and safe bench test. | **HOLD** |
| `srv_014` | Rainwater Harvesting & Guttering Setup | EXP · P✓/A✓ · family gate | **R3** | Gutter/roof access, weather and ladder controls; demonstrate ground-based inspection and safe drainage test. | **HOLD** |

#### Carpentry (7)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_015` | Custom Furniture Making | EXP · P✓/A✓ · no family gate | **R3** | Saw guards, dust extraction, hearing/eye PPE and safe clamping; demonstrate a bench cut/joinery task. | **HOLD** |
| `srv_016` | Door & Window Frame Fitting | EXP · P✓/A✓ · no family gate | **R3** | Drilling/service-location checks, lifting and secure fixings; demonstrate plumb, level and anchor checks. | **HOLD** |
| `srv_017` | Kitchen Cabinetry & Shelving | EXP · P✓/A✓ · no family gate | **R3** | Cutting/dust, load ratings and anti-tip anchoring; assemble and load-check a representative mock cabinet. | **HOLD** |
| `srv_018` | Roof Truss & Timber Framing | EXP · P✓/A✓ · no family gate | **R4** | Structural load paths, temporary works and work-at-height boundary; require qualified structural review; no pilot. | **HOLD** |
| `srv_019` | Wood Floor Sanding & Varnishing | EXP · P✓/A✓ · no family gate | **R3** | Dust extraction, sanding tools, flammable finishes and ventilation; demonstrate surface prep and safe storage. | **HOLD** |
| `srv_020` | Locksmithing & Door Lock Repair | EXP · P✓/A✓ · no family gate | **R3** | Key custody, access consent, non-destructive scope and privacy; demonstrate lawful mock lock service; verify references. | **HOLD** |
| `srv_021` | Ceiling Board & Gypsum Installation | EXP · P✓/A✓ · no family gate | **R3** | Overhead lifting, ladders, dust and hidden services; demonstrate safe panel handling and fixing at ground/mock height. | **HOLD** |

#### Masonry (7)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_022` | Bricklaying & Block Foundation | EXP · P✓/A✓ · no family gate | **R4** | Foundation/structural scope, excavation stability and utility checks; require specialist design boundary; no pilot. | **HOLD** |
| `srv_023` | Wall Plastering & Skimming | EXP · P✓/A✓ · no family gate | **R2** | Dust, cement/lime contact, ventilation and work-at-height limits; demonstrate mix control and finish on a sample wall. | **P1** |
| `srv_024` | Floor & Wall Tile Laying | EXP · P✓/A✓ · no family gate | **R3** | Tile cutting/silica, wet-floor slips, eye protection and waste; demonstrate wet-cut setup and level finish. | **HOLD** |
| `srv_025` | Compound Paving Block Installation | EXP · P✓/A✓ · no family gate | **R3** | Manual handling, compaction, drainage fall and trip hazards; demonstrate base preparation and level check. | **HOLD** |
| `srv_026` | Concrete Slab & Beam Casting | EXP · P✓/A✓ · no family gate | **R4** | Structural design, reinforcement, formwork, concrete placement and curing; require engineering boundary; no pilot. | **HOLD** |
| `srv_027` | Perimeter Wall & Fence Construction | EXP · P✓/A✓ · no family gate | **R3** | Digging/underground services, boundary consent, stability and lifting; demonstrate safe layout and post setting. | **HOLD** |
| `srv_028` | Terrazzo Floor Installation & Polishing | EXP · P✓/A✓ · no family gate | **R3** | Silica/dust suppression, rotating polisher and wet-slip controls; demonstrate guarded sample polishing. | **HOLD** |

#### Metalwork (5)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_029` | Burglar Proofing & Window Grilles | EXP · P✓/A✓ · no family gate | **R3** | Sharp edges, grinder/cutoff guards, secure fixing and lifting; demonstrate guarded fabrication on a sample. | **HOLD** |
| `srv_030` | Metal Gate Fabrication & Repair | EXP · P✓/A✓ · no family gate | **R3** | Gate weight, pinch/crush points, secure support and hot-work boundary; demonstrate braced mock repair. | **HOLD** |
| `srv_031` | Arc & Gas Welding On-Site | CERT · P✓/A✓ · no family gate | **R4** | Hot-work PPE, fire watch, cylinder security, ventilation and burn response; independently verify claimed credential. | **HOLD** |
| `srv_032` | Iron Sheet Roofing & Cladding | EXP · P✓/A✓ · no family gate | **R4** | Roof fall/weather/wind controls, sheet edges and rescue plan; only mock/ground demo; no pilot. | **HOLD** |
| `srv_033` | Aluminium Window & Partition Fitting | EXP · P✓/A✓ · no family gate | **R3** | Glass/metal handling, sharp edges, load anchors and height; demonstrate secure mock-frame install. | **HOLD** |

#### Painting (2)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_034` | Interior & Exterior Wall Painting | EXP · P✓/A✓ · no family gate | **R2** | Ventilation, ladder limits, surface preparation and product-label use; demonstrate sample prep/coat. | **P1** |
| `srv_035` | Waterproofing & Damp Proof Treatment | CERT · P✓/A✓ · no family gate | **R3** | Chemical/product handling, ventilation, roof/fall boundaries and moisture diagnosis; demonstrate sample system. | **HOLD** |

### Cleaning (25 services)

#### Housekeeping (9)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_036` | Deep Home & Move-In Cleaning | EXP · P✓/A✓ · no family gate | **R2** | Chemical labels/dilution, glove use, valuables and customer-room consent; demo a room-cleaning sequence; no biohazards or heights. | **P0** |
| `srv_037` | Routine Domestic House Cleaning | EXP · P✓/A✓ · no family gate | **R1** | Customer access, valuables, mild labelled products and privacy; demonstrate a routine clean and room handover. | **P0** |
| `srv_038` | Carpet & Rug Steam Cleaning | EXP · P✓/A✓ · no family gate | **R2** | Steam/burns, electrical leads, trip/slip and fabric test; demonstrate controlled machine setup on a sample. | **P1** |
| `srv_039` | Sofa & Upholstery Shampooing | EXP · P✓/A✓ · no family gate | **R2** | Chemical dilution, fabric colour-fastness and wet-floor control; demonstrate spot test and extraction. | **P1** |
| `srv_040` | Mattress Sanitization & Stain Removal | EXP · P✓/A✓ · no family gate | **R2** | Product labels, ventilation, skin-contact and truthful sanitation claims; demo a fabric spot test; no medical/biohazard claims. | **P1** |
| `srv_041` | Curtain & Blind Washing | EXP · P✓/A✓ · no family gate | **R2** | Ladders, window access, falling objects and fabric care; demonstrate ground-level removal/rehang or safe step platform use. | **P1** |
| `srv_042` | Post-Construction Site Clean-up | EXP · P✓/A✓ · no family gate | **R3** | Construction dust, sharp debris, unknown chemicals and PPE; demo hazard recognition; exclude asbestos/unknown hazardous waste. | **HOLD** |
| `srv_043` | Office & Commercial Space Cleaning | EXP · P✓/A✓ · no family gate | **R2** | After-hours access, keys, confidential material, chemical segregation and sign-in/out; verify a relevant work reference. | **P1** |
| `srv_060` | Compound Pressure Washing | EXP · P✓/A✓ · no family gate | **R3** | High-pressure injection, flying debris, electrical isolation, runoff and slips; demonstrate pressure-control on a shielded surface. | **HOLD** |

#### Laundry (4)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_044` | Hand Washing & Line Drying | EXP · P✓/A✓ · no family gate | **R1** | Laundry separation, detergent labels, customer property and hygienic drying; demonstrate handwash and clean handover. | **P0** |
| `srv_045` | Ironing & Wardrobe Organization | EXP · P✓/A✓ · no family gate | **R2** | Iron burns, electrical cord safety and garment labelling; demonstrate temperature selection and safe cool-down. | **P0** |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | EXP · P✓/A✓ · no family gate | **R2** | Material compatibility, ventilation, labelled cleaners and colourfastness; demo a small-area test and brush technique. | **P0** |
| `srv_047` | Bedding & Heavy Blanket Washing | EXP · P✓/A✓ · no family gate | **R2** | Heavy wet-load ergonomics, hygiene and property separation; demonstrate lifting and sorting without strain. | **P1** |

#### Gardening (6)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_048` | Lawn Mowing & Grass Trimming | EXP · P✓/A✓ · no family gate | **R3** | Mower guards, flying debris, hearing/eye PPE, fuel and bystander distance; demonstrate on a secured test patch. | **HOLD** |
| `srv_049` | Hedge Cutting & Tree Pruning | EXP · P✓/A✓ · no family gate | **R4** | Tree-fall zone, powered cutting, overhead lines and height rescue; require specialist competence and references; no pilot. | **HOLD** |
| `srv_050` | Garden Bed Planting & Weed Control | EXP · P✓/A✓ · no family gate | **R2** | Manual weed removal, plant identification and tool hygiene; demo planting/soil handling; exclude pesticide/herbicide application. | **P0** |
| `srv_051` | Compound Leaf Raking & Sweeping | EXP · P✓/A✓ · no family gate | **R1** | Manual-tool ergonomics, trip hazards and safe waste handling; demonstrate compound sweep/rake and bagging. | **P0** |
| `srv_052` | Lawn Sprinkler System Installation | EXP · P✓/A✓ · no family gate | **R2** | Water isolation, buried-service checks, pressure/leak test and electrical boundary; demonstrate a small mock irrigation loop. | **P1** |
| `srv_053` | Organic Fertilizer & Soil Conditioning | EXP · P✓/A✓ · no family gate | **R2** | Label/SDS, dust exposure, storage and runoff; demonstrate measured manual application; no pesticide claims. | **P1** |

#### Fumigation (6)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_054` | Termite & Ant Extermination | CERT · P✓/A✓ · family gate | **R4** | Pesticide label/dose, ventilation, PPE, re-entry notice and exposure response; specialist demo on inert mock only. | **HOLD** |
| `srv_055` | Mosquito & Bedbug Fumigation | CERT · P✓/A✓ · family gate | **R4** | Pesticide label, occupant/pet exclusion, ventilation, re-entry and emergency response; specialist credential/reference review. | **HOLD** |
| `srv_056` | Cockroach & Rodent Baiting | CERT · P✓/A✓ · family gate | **R4** | Bait toxicity, child/pet access, label/storage and disposal; demonstrate locked, labelled mock bait placement. | **HOLD** |
| `srv_057` | Water Tank Scrubbing & Disinfection | EXP · P✓/A✓ · family gate | **R4** | Disinfection concentration, water-contact safety, tank-edge fall/confined-space controls; no entry in pilot; specialist demo. | **HOLD** |
| `srv_058` | Swimming Pool Cleaning & Balancing | CERT · P✓/A✓ · family gate | **R3** | Pool-chemical dosing/SDS, ventilation, mixing prohibition, slips and water-edge boundaries; demonstrate water test on mock sample. | **HOLD** |
| `srv_059` | Bio-Septic Tank Bacteria Treatment | CERT · P✓/A✓ · family gate | **R4** | Septic biology, gas/confined-space and exposure boundary; outside-only dosing, no entry/opening; specialist verification; no pilot. | **HOLD** |

### Technology (25 services)

#### Computing (9)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_061` | Laptop Screen & Keyboard Repair | CERT · P✓/A✓ · no family gate | **R3** | Battery/electrical isolation, ESD, sharp tools, data privacy and e-waste; demonstrate a model-device repair. | **HOLD** |
| `srv_062` | Desktop PC Building & Upgrades | EXP · P✓/A✓ · no family gate | **R2** | ESD, power-supply isolation, component handling and customer data; demo a bench build and POST/boot checks. | **P1** |
| `srv_063` | Wi-Fi Router & Mesh Configuration | EXP · P✓/A✓ · no family gate | **R2** | Router credentials, secure reset, Wi-Fi encryption and customer data; demo hardening on a test network; never retain passwords. | **P1** |
| `srv_064` | Ethernet LAN Cable Trunking | EXP · P✓/A✓ · no family gate | **R3** | Drill/ladder, hidden services, cable separation and property consent; demonstrate a mock trunking route and cable test. | **HOLD** |
| `srv_065` | Operating System Reinstall & Speedup | EXP · P✓/A✓ · no family gate | **R2** | Consent, backup/data-loss disclosure, licensed software and account credentials; demo a clean test-device reinstall. | **P1** |
| `srv_066` | Virus, Malware & Ransomware Cleanup | EXP · P✓/A✓ · no family gate | **R3** | Evidence preservation, phishing, customer credential privacy and malware-safe handling; demo isolation/cleanup on a sandbox. | **HOLD** |
| `srv_067` | Data Recovery from Damaged Hard Drives | CERT · P✓/A✓ · no family gate | **R3** | Data confidentiality, chain of custody, no promise of recovery and safe media handling; demo on non-customer sample media. | **HOLD** |
| `srv_068` | Printer & Scanner Setup / Unclogging | EXP · P✓/A✓ · no family gate | **R2** | Electrical unplugging, toner/ink exposure, pinch points and customer data; demo a safe paper-path/unclogging task. | **P1** |
| `srv_085` | Generator Automatic Transfer Switch (ATS) | CERT · P✓/A✓ · no family gate | **R4** | ATS mains/generator switching, backfeed and isolation; re-map family, specialist qualification and engineering review; no pilot. | **HOLD** |

#### MobileRepair (5)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_069` | Smartphone Screen Replacement | EXP · P✓/A✓ · no family gate | **R2** | Lithium battery/fire awareness, ESD, blade control and data privacy; demonstrate a screen swap on a training phone. | **P1** |
| `srv_070` | Phone Battery & Charging Port Repair | EXP · P✓/A✓ · no family gate | **R3** | Battery puncture/fire, charging-port shorts and ESD; demonstrate safe isolation on a practice device. | **HOLD** |
| `srv_071` | Water Damage Phone Decontamination | EXP · P✓/A✓ · no family gate | **R3** | Contaminated/liquid-damaged device handling, battery isolation and data privacy; demo controlled triage, no recovery promise. | **HOLD** |
| `srv_072` | Tablet Screen & Glass Repair | EXP · P✓/A✓ · no family gate | **R2** | Glass/sharp fragments, battery isolation, ESD and data privacy; demonstrate a tablet screen change on a mock device. | **P1** |
| `srv_073` | Smartwatch Battery & Screen Service | EXP · P✓/A✓ · no family gate | **R2** | Small-cell battery, optical seals, sharp tools and water-resistance claims; demonstrate battery/screen work on a practice unit. | **P1** |

#### AudioVisual (5)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_074` | DStv & Satellite Dish Alignment | EXP · P✓/A✓ · no family gate | **R3** | Roof/ladder, wind, falling dish, cable route and weather stop-work; demonstrate a ground mock alignment. | **HOLD** |
| `srv_075` | Wall-Mount TV Installation | EXP · P✓/A✓ · no family gate | **R3** | Wall substrate, anchor selection, TV weight, hidden services and anti-tip safety; demo fixings on a test panel. | **HOLD** |
| `srv_076` | Home Theater & Soundbar Setup | EXP · P✓/A✓ · no family gate | **R2** | Cable trip control, power isolation, lifting and client device privacy; demonstrate an orderly audio setup. | **P1** |
| `srv_077` | LED / OLED TV Motherboard Repair | CERT · P✓/A✓ · no family gate | **R3** | Stored capacitor/high-voltage awareness, ESD and test isolation; specialist bench demo; verify claimed qualification. | **HOLD** |
| `srv_078` | Projector & Screen Conference Setup | EXP · P✓/A✓ · no family gate | **R2** | Cable ramps, lifting, venue egress and electrical checks; demonstrate safe setup/strike in a mock room. | **P1** |

#### ApplianceRepair (6)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_079` | Refrigerator Compressor & Gas Refill | CERT · P✓/A✓ · no family gate | **R4** | Refrigerant pressure, recovery/venting, electrical isolation and environmental handling; verify technical competence/licence scope; no pilot. | **HOLD** |
| `srv_080` | Washing Machine Drum & Pump Fix | CERT · P✓/A✓ · no family gate | **R3** | Mains isolation, heavy appliance movement, water leaks and pinch points; demonstrate pump/drum diagnosis on a mock unit. | **HOLD** |
| `srv_081` | Microwave & Oven Electronic Repair | EXP · P✓/A✓ · no family gate | **R4** | Microwave high-voltage capacitor, mains isolation and burn/fire hazards; specialist bench demo only; no pilot. | **HOLD** |
| `srv_082` | Air Conditioner Servicing & Re-Gassing | CERT · P✓/A✓ · no family gate | **R4** | Refrigerant pressure, leak/recovery, electrical isolation and ventilation; verify technical competence/licence scope; no pilot. | **HOLD** |
| `srv_083` | Electric Cooker & Hob Repair | EXP · P✓/A✓ · no family gate | **R3** | Mains isolation, fire/thermal checks and correct test instruments; demonstrate on a dead cooker board. | **HOLD** |
| `srv_084` | Water Dispenser Sanitization & Repair | EXP · P✓/A✓ · no family gate | **R2** | Food-contact sanitation, water quality, electrical isolation and leak test; demonstrate clean/repair on a mock dispenser. | **P1** |

### Automotive (20 services)

#### VehicleRepair (7)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_086` | Brake Pad Replacement & Bleeding | EXP · P✓/A✓ · no family gate | **R4** | Brake system safety, correct parts/torque, bleed/leak and road test boundaries; require independent practical verification; no pilot. | **HOLD** |
| `srv_087` | Engine Oil & Filter Service (Home Visit) | EXP · P✓/A✓ · no family gate | **R3** | Hot oil, vehicle support, spill capture and waste handling; demonstrate on a secured vehicle mock; no work under unsupported vehicle. | **HOLD** |
| `srv_088` | Spark Plug & Fuel Injector Cleaning | EXP · P✓/A✓ · no family gate | **R3** | Fuel vapour/fire, ignition sources, ventilation and spill response; demonstrate on a de-energized training system. | **HOLD** |
| `srv_089` | Suspension Bush & Shock Absorber Fitting | EXP · P✓/A✓ · no family gate | **R4** | Vehicle support, spring energy, alignment and crush risk; require specialist assessor and references; no pilot. | **HOLD** |
| `srv_090` | Clutch Plate & Master Cylinder Fix | EXP · P✓/A✓ · no family gate | **R4** | Clutch/hydraulic integrity, vehicle support and safe function test; verify specialist competence; no pilot. | **HOLD** |
| `srv_091` | Radiator Flush & Overheating Repair | EXP · P✓/A✓ · no family gate | **R3** | Hot coolant/pressure, burns, spill capture and disposal; demonstrate a cooled mock system and leak test. | **HOLD** |
| `srv_092` | Car OBD-II Computer Diagnostics | CERT · P✓/A✓ · no family gate | **R3** | Safe stationary diagnostic process, customer data and no unverified safety-system reset; demo a test vehicle scan. | **HOLD** |

#### AutoElectrical (5)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_093` | Car Battery Testing & Replacement | EXP · P✓/A✓ · family gate | **R3** | High current, polarity, battery acid/shorts and safe lifting; demonstrate test/replacement on an isolated vehicle. | **HOLD** |
| `srv_094` | Alternator & Starter Motor Rebuild | CERT · P✓/A✓ · family gate | **R3** | Starter/alternator bench isolation, rotating parts and high current; verify practical competence and parts test. | **HOLD** |
| `srv_095` | Car Air Conditioning Gas & Leak Fix | CERT · P✓/A✓ · family gate | **R4** | Automotive refrigerant pressure/recovery and electrical isolation; verify specialist competence/licence scope; no pilot. | **HOLD** |
| `srv_096` | Headlight & Tail-Light Bulb Wiring | EXP · P✓/A✓ · family gate | **R3** | Vehicle circuit isolation, correct fuse/load and lighting function; demonstrate wiring test on a training loom. | **HOLD** |
| `srv_097` | Car Alarm & GPS Tracker Installation | CERT · P✓/A✓ · family gate | **R3** | Vehicle wiring, privacy/location consent, secure credentials and tamper risk; demonstrate a mock install; verify references. | **HOLD** |

#### BodaService (4)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_098` | Motorcycle Engine Oil & Carburetor Tune | EXP · P✓/A✓ · no family gate | **R3** | Hot oil, fuel, ventilation, spill control and stand stability; demonstrate on a secured motorcycle stand. | **HOLD** |
| `srv_099` | Motorcycle Chain, Sprocket & Brake Pad | EXP · P✓/A✓ · no family gate | **R4** | Brake/chain adjustment and wheel security; verify torque/function and roadworthiness on a static stand; no pilot. | **HOLD** |
| `srv_100` | Motorcycle Tyre Tube Puncture Repair | EXP · P✓/A✓ · no family gate | **R3** | Roadside traffic, stable wheel support, inflation pressure and safe work-zone visibility; demonstrate at a controlled stand. | **HOLD** |
| `srv_101` | Motorcycle Electrical & Battery Fix | EXP · P✓/A✓ · no family gate | **R3** | Motorcycle battery short/acid, polarity and electrical test; demonstrate on an isolated practice bike. | **HOLD** |

#### AutoDetailing (4)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_102` | Mobile Car Foam Wash & Vacuum | EXP · P✓/A✓ · no family gate | **R2** | Approved wash products, runoff/slips, vehicle consent and safe parking; demonstrate low-pressure wash; no roadside exposure. | **P0** |
| `srv_103` | Car Body Scratch Buffing & Waxing | EXP · P✓/A✓ · no family gate | **R2** | Paint compatibility, polisher heat, eye protection and customer damage consent; demo on a test panel. | **P1** |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | EXP · P✓/A✓ · no family gate | **R2** | Material test, chemical ventilation, wet-floor and customer-property controls; demonstrate on a sample interior panel. | **P0** |
| `srv_105` | Headlight Restoration & UV Coating | EXP · P✓/A✓ · no family gate | **R2** | UV-coating label/PPE, ventilation and eye/skin protection; demonstrate on a sample lens; no clinical claims. | **P1** |

### Personal (20 services)

#### BeautyGrooming (5)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_106` | Men's Doorstep Haircut & Beard Trim | EXP · P✓/A✓ · no family gate | **R2** | Tool disinfection, blade/sharps handling, consent and skin-safety; demonstrate a hygienic cut on a mannequin. | **P0** |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | EXP · P✓/A✓ · no family gate | **R2** | Scalp/hair consent, hygiene, product disclosure and safe workstation; demonstrate a braid on a mannequin. | **P0** |
| `srv_108` | Doorstep Manicure & Pedicure Gel Service | EXP · P✓/A✓ · no family gate | **R3** | Instrument sterilization, skin integrity, gel/chemical ventilation and allergy disclosure; demonstrate on a practice hand. | **HOLD** |
| `srv_109` | Bridal & Event Makeup Application | EXP · P✓/A✓ · no family gate | **R2** | Product ingredients, hygiene, allergy/skin consent and photo permission; demonstrate makeup on a mannequin/test surface. | **P0** |
| `srv_110` | Therapeutic Full Body Massage at Home | CERT · P✓/A✓ · no family gate | **R3** | Consent, privacy, boundaries, contraindications and stop signals; demonstrate non-therapeutic technique on a model; verify credential claim. | **HOLD** |

#### Tutoring (7)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_111` | Primary School Mathematics Tutoring | CERT · P✓/A✓ · no family gate | **R3** | Child safeguarding, guardian consent, visible-session rules and age-appropriate pedagogy; mock lesson; no private unsupervised pilot. | **HOLD** |
| `srv_112` | Secondary O-Level Science & Physics | CERT · P✓/A✓ · no family gate | **R3** | Child safeguarding, guardian consent, visible venue and subject accuracy; teach a sample problem; no private unsupervised pilot. | **HOLD** |
| `srv_113` | English Reading & Literacy Coaching | CERT · P✓/A✓ · no family gate | **R3** | Child safeguarding, guardian consent, learner dignity and age-appropriate literacy; sample lesson; no private unsupervised pilot. | **HOLD** |
| `srv_114` | Luganda / Swahili Language Lessons | EXP · P✓/A✓ · no family gate | **R2** | Lesson scope, learner consent, privacy and safeguarding if minor; teach a sample language lesson; verify one relevant reference. | **P1** |
| `srv_115` | Beginner Piano & Keyboard Coaching | EXP · P✓/A✓ · no family gate | **R2** | Instrument/electrical cable safety, learner supervision and safeguarding if minor; demonstrate a beginner lesson on a practice keyboard. | **P1** |
| `srv_116` | Acoustic Guitar Lessons for Kids | EXP · P✓/A✓ · no family gate | **R3** | Child safeguarding, visible sessions, instrument condition and lesson consent; demo on a practice guitar; no private unsupervised pilot. | **HOLD** |
| `srv_117` | Kids Swimming Instruction | CERT · P✓/A✓ · no family gate | **R4** | Drowning prevention, rescue readiness, pool barriers and guardian consent; independently observe water competence; no pilot. | **HOLD** |

#### CateringEvents (6)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_118` | Private Home Chef & Meal Prep | EXP · P✓/A✓ · no family gate | **R3** | Handwashing, cross-contamination, allergens, temperature and food-contact surfaces; observed meal-prep demo; verify references. | **HOLD** |
| `srv_119` | Event Barbecue & Roasting Specialist | EXP · P✓/A✓ · no family gate | **R3** | Open-flame/fire response, food temperature, allergens and crowd separation; controlled grill demo; no live event pilot. | **HOLD** |
| `srv_120` | Custom Birthday & Wedding Cake Baking | EXP · P✓/A✓ · no family gate | **R3** | Food hygiene, allergens, storage/temperature and truthful ingredient disclosure; observed bake/decorate demo and sample. | **HOLD** |
| `srv_121` | Event Sound System & PA DJ Setup | EXP · P✓/A✓ · no family gate | **R2** | Cable/electrical safety, lifting, venue egress and sound exposure; demonstrate setup/strike on mock equipment. | **P1** |
| `srv_122` | Event Photography & Portrait Shoots | EXP · P✓/A✓ · no family gate | **R2** | Adult consent, image rights/privacy, secure storage and location safety; deliver sample shoot/edit; no child images in first cohort. | **P0** |
| `srv_123` | Event Videography & Highlight Reel | EXP · P✓/A✓ · no family gate | **R2** | Adult consent, location/audio privacy, secure storage and safe event movement; deliver sample clip; no child images in first cohort. | **P0** |

#### Fitness (2)

| Original ID | Exact catalogue service name | Current signal | Proposed risk | Service-specific onboarding/training, practical demo and check emphasis | Kampala pilot |
|---|---|---|---|---|---|
| `srv_124` | Home Personal Fitness Training & Calisthenics | CERT · P✓/A✓ · family gate | **R3** | Health screening boundary, safe progression, first aid/stop signals and no diagnosis; demonstrate a regression/progression; verify references. | **HOLD** |
| `srv_125` | Outdoor Yoga & Stretching Sessions | CERT · P✓/A✓ · family gate | **R3** | Health screening boundary, safe modifications, consent and stop signals; demonstrate a beginner sequence; no medical claims. | **HOLD** |

## 5. Special-risk findings and limited Kampala pilot recommendation

### Cross-cutting risk findings

1. **Catalogue selection is not service approval.** All 125 services can be selected as primary and additional; a worker profile can carry more than one service. That does not establish qualifications, licensing, training completion, insurance, safe equipment, or permission for a specific job. Quote/activation gates are not a substitute for scope-specific checks.
2. **Family-key licensing creates under/over-inclusion risk.** The five platform-gated keys and ATS/refrigerant examples in §2 require a service-ID mapping/legal review. Do not infer that an absent gate means the work is unrestricted, or that an existing gate means legal compliance has been achieved. The platform’s own code says references are manually reviewed, not checked with the issuing authority.
3. **Electricity, stored energy, refrigerant and structural work need expert scope boundaries.** Electrical installation, ATS/generator work, high-voltage microwave/TV service, refrigerant charging, roofs, elevated tanks, foundations/beams, welding and safety-critical vehicle repairs have potentially severe failure modes. Require independent technical review before designing assessments or any launch; do not use a short generic customer-safety module as clearance.
4. **Chemicals, water and confined-space boundaries matter.** Fumigation, pool balancing, disinfection, septic work and pressure washing need substance-specific label/SDS, exposure, re-entry, runoff, PPE and emergency controls. Tank/septic entry and unknown confined-space work are excluded from the proposed pilot. Confirm product and method boundaries with qualified safety/legal owners.
5. **Children and intimate in-home work need specific safeguards.** Primary/secondary/literacy tutoring, children’s music and swimming, plus in-home grooming/massage/fitness, create risks not answered by an ID check or a generic etiquette card. Set guardian/consent, visible-session, venue, contact, photography and incident rules; determine whether any additional screening is lawful and available before launch. No unsupervised child-facing home work or child imagery in P0.
6. **Digital/device services handle sensitive credentials and personal data.** Router configuration, malware cleanup and data recovery need consent, credential minimization, backup/loss disclosure, data confidentiality and secure deletion/return rules. Define a data-access and evidence policy before operationalizing these services.

### Recommended narrow pilot (recommendation only)

A small, invitation-only, appointment-based Kampala cohort may be considered from these **14** services only; no inference is made that any service is legally cleared or that the current app has a service-level pilot switch:

- `srv_036` — **Deep Home & Move-In Cleaning** (`Cleaning → Housekeeping`, EXP; proposed R2).
- `srv_037` — **Routine Domestic House Cleaning** (`Cleaning → Housekeeping`, EXP; proposed R1).
- `srv_044` — **Hand Washing & Line Drying** (`Cleaning → Laundry`, EXP; proposed R1).
- `srv_045` — **Ironing & Wardrobe Organization** (`Cleaning → Laundry`, EXP; proposed R2).
- `srv_046` — **Shoe & Sneaker Deep Care Cleaning** (`Cleaning → Laundry`, EXP; proposed R2).
- `srv_050` — **Garden Bed Planting & Weed Control** (`Cleaning → Gardening`, EXP; proposed R2).
- `srv_051` — **Compound Leaf Raking & Sweeping** (`Cleaning → Gardening`, EXP; proposed R1).
- `srv_102` — **Mobile Car Foam Wash & Vacuum** (`Automotive → AutoDetailing`, EXP; proposed R2).
- `srv_104` — **Car Interior Deep Shampoo & Leather Care** (`Automotive → AutoDetailing`, EXP; proposed R2).
- `srv_106` — **Men's Doorstep Haircut & Beard Trim** (`Personal → BeautyGrooming`, EXP; proposed R2).
- `srv_107` — **Women's Braiding, Dreadlocks & Weaving** (`Personal → BeautyGrooming`, EXP; proposed R2).
- `srv_109` — **Bridal & Event Makeup Application** (`Personal → BeautyGrooming`, EXP; proposed R2).
- `srv_122` — **Event Photography & Portrait Shoots** (`Personal → CateringEvents`, EXP; proposed R2).
- `srv_123` — **Event Videography & Highlight Reel** (`Personal → CateringEvents`, EXP; proposed R2).

**P0 entry conditions (all are recommendations, and must be approved/operational before an actual pilot):**

1. Approve precise work scope and exclusions per P0 item. In particular: no biohazard/medical waste or unknown chemical use in deep cleaning; no pesticide or powered-tool application under manual garden-bed work; use only labelled products and safe heat/electrical practice; grooming/makeup must use sanitation/consent and disclosed products; car washing/detailing must control runoff, parking, vehicle consent and property damage; photography/videography is adults-only with clear image consent, secure storage and deletion rules. No task may expand into a higher-tier service without separate approval.
2. Keep existing verified-identity/KYC, approved-training, admin activation, adult eligibility and platform policy gates intact. A training-programme owner must first resolve A2-B’s evidence/completion blocker; this audit cannot substitute for that approval.
3. Build and approve universal onboarding plus R1/R2 modules, accurate local-language delivery, service-specific checklists, observed practical-demonstration criteria, accessibility/appeal handling, and a trustworthy completion/evidence record. No assessment questions, pass scores, attendance evidence or completion record are created by this report.
4. Verify competence using the approved criteria for the exact P0 service, along with the recommended identity/experience checks in §3. Assign a named reviewer/assessor, a way to record the decision and corrections, and an incident/stop-work contact; resolve privacy/retention and customer consent before collecting extra documents or references.
5. Start with restricted geography, daylight/time windows, known/consenting customers and a capped worker/job cohort selected by accountable operators. Define the actual cap, monitoring metrics, incident thresholds and pause authority before launch; this report does not invent those operating numbers.
6. Review completion quality, customer/worker complaints, incidents/near misses, cancellations, scope changes and assessment consistency before any P1 expansion. Independently review any adverse event and pause the affected service when its approved trigger is reached.

`P1` rows are not proposed for the first cohort. They are only candidates for a later, separately reviewed stage; `HOLD` rows are excluded from this limited pilot. No P0 tag implies production readiness or employee/contractor status.

## 6. Unresolved business, safety and legal decisions

- **Regulatory scope:** Which exact service tasks and family keys require a licence or other credential in the intended Kampala operating area? Which authority is competent, how can a reference be authenticated, what validity/expiry and renewal rules apply, and who owns appeals? Have a qualified Ugandan legal adviser and relevant authorities confirm; the platform list is not a substitute.
- **Taxonomy and product scope:** Should ATS move to an electrical/specialist family? How should refrigerator/AC refrigerant work map? Does `AutoElectrical` correctly cover car A/C? Are platform gates per family too broad for simple tasks? What is the source-of-truth mapping from `srv_ID` to job `category`, and how should unknown/unmapped services fail closed? Resolve before implementation, not by changing names in this audit.
- **Credential policy:** For each `CERTIFICATE`/`EXPERIENCE` entry, what evidence is accepted, by whom and for which specific task; when is a credential a commercial policy versus a legal condition; how are authenticity, issuer, expiry and comparable experience handled? What is the refusal, correction and appeal path?
- **Training ownership and evidence:** Who approves curriculum/version, instructors, attendance, accommodations, assessments, practical assessor competence, retraining and pass criteria? What trusted source proves attendance/competence, how is evidence protected/retained, and what operator may approve completion? These are the unresolved A2-B blockers; do not bypass them.
- **Worker/customer safeguards:** What identity/guarantor checks are appropriate and proportionate? What lawful/available reference or background check exists, if any? What consent, minimization, retention, security and correction process applies to NIN, references, photos, credentials, household data and customer/device content? Decide children/vulnerable-person, in-home, intimate-service, key custody and photography boundaries.
- **Safety/commercial controls:** Who provides and inspects PPE/tools; what insurance, warranty, liability, customer property protection, incident response, emergency referral and compensation process applies? Which tasks require competent supervision, a site check, permit, ventilation, rescue plan or environmental/waste control? Confirm scope with appropriate specialists; this report does not declare legal duties.
- **Pilot operations:** Define Kampala boundaries, service availability hours, customer eligibility, cohort cap, scheduling/check-in, supervisor availability, monitoring/quality metrics, incident/near-miss stop thresholds, escalation, refunds/disputes and a rollback owner. Decide whether service-level eligibility should be explicitly represented and enforced by service ID rather than relying on catalogue flags or a broad family key.

## 7. Next steps for the training specification

1. Have product, training, safety, operations and legal owners approve the catalogue mapping and the proposed R1–R4 definitions, including task-level boundaries and the ATS/refrigerant/child-service exceptions. Record decisions and owners outside this audit before changing production policy.
2. For each service, write a scoped job/task card: included/excluded tasks, foreseeable hazards, required tools/PPE, stop-work conditions, customer consent, safe method, first-response/escalation and job-close evidence. Use the focus column as a planning prompt, not a completed lesson.
3. Design the universal onboarding and tier-specific material, then author **separate service-specific modules** for specialist hazards. Specify audience/language/accessibility, approved version, instructor, delivery mode, materials, update/expiry rules and safe alternative for a worker who cannot demonstrate a task.
4. Define observable practical assessments and qualification/experience checks with competent assessors. Specify evidence source, issuer/reference verification where adopted, identity-binding, recency, correction/appeal, audit trail and privacy retention. Do not invent pass marks or treat video viewing as competence.
5. Resolve trusted attendance/completion and reviewer authority with the A2-B owners. The current fail-closed server path must remain closed until approved evidence and a trustworthy decision writer exist; do not create mock completion evidence.
6. Validate platform licensing and service-ID-to-family mapping against authoritative local advice; decide where unresolved/unmapped or high-risk tasks fail closed. Review insurer, safeguarding, chemical, data and customer-protection requirements with the accountable specialists.
7. Only after approvals, draft a narrowly scoped P0 operational plan, train and assess the cohort under the approved standard, test escalation/incident handling, monitor defined metrics and hold a formal go/no-go review before P1 or any R3/R4 proposal.

## 8. Audit inventory and completeness checks

| Check | Result |
|---|---|
| Catalogue records / unique IDs | 125 / 125; IDs are contiguous `srv_001`–`srv_125`. |
| Main categories / families | 5 / 22; all reproduced above and grouped in the register. |
| Current qualification metadata | 33 `CERTIFICATE`, 92 `EXPERIENCE`; all 125 have explicit primary/additional `true/true`. |
| Proposed risk distribution | R1 3; R2 38; R3 56; R4 28; total 125. |
| Pilot labels | P0 14; P1 27; HOLD 84; total 125. |
| Source basis | `ServiceTaxonomy.kt`, `ServiceCatalogPicker.kt`, repository/profile and Room entities, training UI/status/review/activation paths, `tradeLicensing.ts`, `quoteWorkflow.ts`, `TradeLicensing.kt`, `firestore.rules` and taxonomy/license tests. |
| Changes and tests | This deliverable is a planning report only. No application source, Firebase configuration/rules, worker gate, training approval or PRD was changed. No A2-C tests were run; the catalogue extraction/completeness checks were performed statically. |

**Read-only worktree note:** at the initial/rechecked baseline the report did not exist and the worktree already contained 39 modified tracked files, 75 deleted coverage artifacts and 2 untracked files (no staged changes). This audit preserved those changes and did not stage, commit, push, deploy, delete or revert anything. The only file created for A2-C is this report.

---

**Conclusion:** This catalogue audit is complete as a recommendation document, not an approval. The service names and metadata above are repository facts. Risk tiers, safety controls, qualification/reference recommendations and the proposed P0 list require accountable business/safety/legal approval. Until the separate training evidence/approval blocker is resolved, do not treat any service as pilot-ready or any worker as training-complete based on this report.
