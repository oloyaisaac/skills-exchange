# Skills Exchange Worker Training Programme — A2-D Draft

**Status:** design draft for owner, safety, operations and legal review — **not approved, implemented or a qualification**
**Draft identifier:** `SE-WTP-A2D-DRAFT-0.1` (document label only; no programme-version record exists in the application)
**Scope decision:** retain **all 14** audit-`P0` services as independent training-design candidates. Do not drop, merge or infer one from another. This design scope does **not** approve inclusion in the March 2027 Kampala pilot, live delivery, activation or eligibility to quote. Each service still requires separate owner, legal, qualification, safety, operational, training, evidence and technical readiness decisions.
**Programme milestone only:** no application code, PRD, rules, training record, worker status, deployment or launch decision is changed by this document.

> **Safety and authority boundary.** The course is an internal Skills Exchange programme. It is not a government-recognised qualification or certificate, is not a professional licence, and does not replace legally required training, registration, permits or credentials. Passing training is not identity approval, qualification verification or activation. The current training approval callable remains fail-closed; this document does not provide evidence or authorize a pass.

## 1. Source review and repository facts

### Sources inspected

- `SKILLS_EXCHANGE_TRAINING_CATEGORY_AUDIT.md` — the read-only 125-service audit, including its proposed P0 pool and the distinction between catalogue facts and its risk recommendations.
- `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` — authoritative in-app service rows, IDs, exact names, category, `skillFamily`, `qualExpected`, and catalogue-selection flags.
- `app/src/main/java/com/example/ui/components/ServiceCatalogPicker.kt` — selection UI and the display of `qualExpected`.
- `app/src/main/java/com/example/data/db/Entities.kt`, `app/src/main/java/com/example/data/remote/WorkerTrainingStatus.kt`, `app/src/main/java/com/example/data/remote/FirebaseService.kt`, `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt`, `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` — current worker identity/profile, local study notes, server training observations and review request flow.
- `functions/src/tradeLicensing.ts`, `functions/src/quoteWorkflow.ts`, `functions/src/index.ts`, `functions/src/adminRoles.ts`, and `firestore.rules` — existing licence family gate, KYC/guarantor review, training review, worker activation and client-write boundary.

### Catalogue facts and the 14-service design pool

The audit and source agree on the following exact IDs, names and category relationships. All 14 source rows currently have `qualExpected = EXPERIENCE`, `primaryEligible = true`, and `additionalEligible = true`. The R1/R2 labels below are the **audit's proposed inherent-risk labels**, not source fields or approved controls. All 14 remain independent training-design candidates; no pilot or launch approval is implied.

| ID | Exact catalogue service name | Main category → skill family | Source `qualExpected` | Audit proposal | Current family-key platform licence gate |
|---|---|---|---|---|---|
| `srv_036` | Deep Home & Move-In Cleaning | `Cleaning` → `Housekeeping` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_037` | Routine Domestic House Cleaning | `Cleaning` → `Housekeeping` | `EXPERIENCE` | R1 | None in current gate list |
| `srv_044` | Hand Washing & Line Drying | `Cleaning` → `Laundry` | `EXPERIENCE` | R1 | None in current gate list |
| `srv_045` | Ironing & Wardrobe Organization | `Cleaning` → `Laundry` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_046` | Shoe & Sneaker Deep Care Cleaning | `Cleaning` → `Laundry` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_050` | Garden Bed Planting & Weed Control | `Cleaning` → `Gardening` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_051` | Compound Leaf Raking & Sweeping | `Cleaning` → `Gardening` | `EXPERIENCE` | R1 | None in current gate list |
| `srv_102` | Mobile Car Foam Wash & Vacuum | `Automotive` → `AutoDetailing` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_104` | Car Interior Deep Shampoo & Leather Care | `Automotive` → `AutoDetailing` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_106` | Men's Doorstep Haircut & Beard Trim | `Personal` → `BeautyGrooming` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_107` | Women's Braiding, Dreadlocks & Weaving | `Personal` → `BeautyGrooming` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_109` | Bridal & Event Makeup Application | `Personal` → `BeautyGrooming` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_122` | Event Photography & Portrait Shoots | `Personal` → `CateringEvents` | `EXPERIENCE` | R2 | None in current gate list |
| `srv_123` | Event Videography & Highlight Reel | `Personal` → `CateringEvents` | `EXPERIENCE` | R2 | None in current gate list |

**Preservation rule:** keep IDs, names, categories, families and existing `EXPERIENCE` metadata exactly as above. The course must not rename, split, merge or create catalogue services. A proposed scope boundary in a lesson is an operational control to approve, not a taxonomy edit.

### Existing requirements and gaps (repository facts)

1. **Identity/KYC is a separate decision.** Worker KYC data and review status are separate from the public service catalogue. The KYC review callable is restricted to `verification.review`, and approval has an age-eligibility check. Guarantor submission/review records are separately represented. The current activation callable directly checks approved `worker_kyc.status` and a global `worker_training.status == COMPLETED`; its transaction does not directly query a per-service competency record. Do not infer from the current status that each of the 14 services has been assessed.
2. **Guarantor and KYC linkage needs owner review.** The repository contains two-guarantor application/review flows, but the activation callable's explicit prerequisites are KYC approval and global training completion. Before rollout, owners must confirm whether the approved KYC state is guaranteed to mean every existing guarantor requirement has been satisfied in the live workflow. Do not weaken or silently change either gate as part of this design.
3. **Qualification metadata is not a credential check.** `qualExpected` is displayed by the service picker. It is not a server-side decision proving experience or a licence. The current `REGULATED_TRADES` family list is `Electrical`, `Plumbing`, `Fumigation`, `AutoElectrical`, and `Fitness`. None of the 14 P0 families is in that list. The licensing code itself says that this platform minimum is not a claim of legal completeness and that the submitted reference is not checked against the issuing authority.
4. **Current training is not this programme.** The Android screen contains three local-note modules (`platform_rules`, `escrow_guidelines`, `customer_etiquette`) with displayed durations of 45, 30 and 25 minutes. Local module ticks are study notes; they are not trusted attendance or course evidence. The app has a server status readback, an authenticated review request and a review state. The server permits a `CHANGES_REQUIRED` response but refuses `APPROVE` until a trusted course/attendance evidence source is configured. There is no approved service-by-service curriculum or practical evidence record in the current app.
5. **The global activation bit is distinct.** Activation is a separate administrator decision. Its server path requires approved KYC and global training completion. This draft must not create that completion, bypass that precondition or make an automatic activation decision.
6. **No catalogue/source discrepancy found for the 14 rows.** The report's 14 P0 IDs/names and the corresponding `ServiceTaxonomy.kt` rows match, including family/category and `EXPERIENCE` signal. The audit's risk and P0 labels are recommendations; the application source does not define them.

## 2. Programme model and proposed delivery plan

### Three mandatory layers

A worker seeking a service must complete **all** of:

- **Layer A — General onboarding and orientation:** platform rules, worker conduct, job requests and quotations, pricing/agreements, quality, app use, payments/disputes, reviews/accountability.
- **Layer B — Safety and customer protection:** ten safety modules below. Critical questions/actions are hard gates; high scores elsewhere cannot compensate for a critical miss.
- **Layer C — service-specific module:** one separate module for each service the worker seeks to offer. A pass for one service never grants another. A worker offering multiple P0 services must pass each service module separately.

The course is deliberately modular: all 14 P0 services remain independent training-design candidates, while each worker is assessed for each exact service they request. This is not a recommendation to reduce the design pool and is not approval for the March 2027 Kampala pilot.

### Draft contact-time estimate (not an approved duration rule)

| Layer | Proposed minimum facilitated time | Notes |
|---|---:|---|
| A — 8 common modules | 7 hours | Includes practice and module checks; schedule breaks separately. |
| B — 10 safety modules | 8 hours | Includes role-play and stop-work drills. |
| C — per-service module | 75–210 minutes | Exact estimate appears in each service module; practical observation is additional if venue/equipment requires it. |

Layer A and Layer B total 15 proposed contact hours. Add 75–210 minutes for each requested Layer C service; any additional practical observation, assessment time, breaks and travel are not included where module notes say so. These estimates cannot be translated into calendar days without an owner-approved session length and hours-per-day rule. The current UI shows three local study-note durations totalling 100 minutes while its title says “2–3 Day Rule Training”; those are not comparable course records. Reconcile the UI label, course schedule and evidence model before operational use. No duration or calendar-day claim is approved. Attendance duration alone never passes a knowledge or practical assessment.

### Local teaching method

English is the base language of this draft; no Luganda/Swahili translation is complete or approved. If language support is requested, use a competent interpreter or a translation reviewed by a competent bilingual reviewer; defer a scored assessment if equivalent support is unavailable. Do not improvise legal or medical translations. Use pictures, real-but-safe tools, demonstrations, teach-back and oral responses as equivalent assessment routes. Scenarios below are illustrative Kampala contexts (homes, apartment compounds, parking areas, markets and events); validate them with local instructors and do not present them as legal facts.

## 3. Layer A — General onboarding and orientation

**Layer A pass rule (proposal):** for each A1–A8 separately, attend and participate in the required session, complete the module exercise, meet the provisional 80% knowledge threshold for that module, and pass every explicitly marked critical knowledge item. Every A module also requires an observed scenario, role-play, app-practice or teach-back station, scored under the common Layer A rubric in the assessment-standard draft; record each critical checkpoint independently. A3/A4/A6/A7 retain their named quote, agreement, app and payment/reporting role-plays. Do not average module results. The threshold, station mapping and rubric require owner approval.

### A1. Understanding Skills Exchange and its rules — 45 minutes

- **Objectives:** explain the worker/customer/platform roles; distinguish catalogue selection from competence or approval; identify the scope and status of a job; know where to ask for help.
- **Teaching content:** a service ID/category/family helps describe a request but is not a licence or qualification. Read the request and the agreed scope. The worker controls whether to accept work within their assessed competence and safe scope. The platform's review/quote/payment processes do not guarantee the result or replace professional responsibility. Never claim a government credential or platform verification that was not actually performed. No service may be silently added to a job.
- **Kampala example:** a customer in a residential compound requests a bedroom clean, then asks for roof-gutter work. The worker pauses, explains that gutter work is outside the agreed/assessed scope, and uses the approved re-scope or decline path.
- **Exercise:** sort request cards into “within the named service”, “needs clarification”, “outside scope / stop and refer”; explain why catalogue status does not answer competence.
- **Assessment:** Q1 (critical): “Does seeing a service in the app prove the worker has passed its course?” **Answer: No.** The catalogue is selection metadata; the separate per-service evidence and decision are required. Q2: “A customer adds an unquoted task. What next?” **Answer: Pause, clarify and obtain an approved revised scope/quote or decline.** Doing it silently creates safety, price and dispute risk.
- **Pass:** meet Layer A draft rule; correct both boundary questions.

### A2. Professional conduct and customer communication — 60 minutes

- **Objectives:** communicate respectfully; confirm consent and access; maintain boundaries; handle delay, disagreement and a change of plan without pressure or retaliation.
- **Teaching content:** introduce yourself using the approved account identity; confirm who is authorizing the work; listen and repeat the scope; ask before moving belongings or entering a room; use neutral language; explain delays early; do not threaten, flirt, harass, discriminate, pressure for a rating or solicit unrelated personal information. Keep all decisions and changes in the approved record. Do not photograph or record a person or home without the required consent.
- **Kampala example:** the customer is not home when the worker arrives, but a neighbour offers a key and says to “just go in.” The worker does not accept the neighbour's authority without the customer's approved authorization; contacts the customer through the app and waits or reschedules safely.
- **Exercise:** role-play a late arrival, a customer who is dissatisfied, and a request to enter an unlisted room. The worker must acknowledge, clarify and set a respectful boundary.
- **Assessment:** Q1 (critical): “May a worker enter because a neighbour says it is fine?” **Answer: No, not without verifiable customer authorization.** Q2 (critical): “A customer asks for a private phone number or unwanted personal contact. What is the safe response?” **Answer: Decline politely, keep communication on the approved channel, and report harassment/pressure through the safety path.**
- **Pass:** meet Layer A draft rule; role-play has no coercion, unauthorized entry or retaliation.

### A3. Understanding job requests and preparing quotations — 60 minutes

- **Objectives:** identify task, location, access, quantity, materials, timing and exclusions; ask clarifying questions; quote only the assessed service and scope.
- **Teaching content:** compare the request to the service module's allowed scope; identify unknowns; distinguish labour, materials, travel/other approved charges; state assumptions and exclusions; avoid diagnosing a hidden problem from a photo; use only approved quote fields; pause if safety information is missing. If inspection is needed, obtain permission and stop at unsafe conditions. Never promise a specific outcome that depends on unseen damage/materials.
- **Kampala example:** an interior-car cleaning request says “clean seats,” but does not say whether it includes leather treatment, child seats or pet contamination. Ask which surfaces and whether the car is in a safe permitted parking bay; exclude child-restraint removal and biological contamination unless separately approved.
- **Exercise:** turn three vague requests into a scope checklist and a list of questions before quoting.
- **Assessment:** Q1 (critical): “The picture does not show the material or hazard. Should you guess?” **Answer: No; ask or limit the quote to known scope.** Q2 (critical): “The customer asks for work outside the service module. Can a higher quote make it acceptable?” **Answer: No.** Price does not make an unassessed task safe or authorized.
- **Pass:** meet Layer A draft rule; quote-role-play identifies scope, exclusions and at least one uncertainty.

### A4. Pricing, agreements and avoiding misunderstandings — 60 minutes

- **Objectives:** produce a transparent quote; explain materials and assumptions; use an agreement/change process; avoid surprise charges and false payment claims.
- **Teaching content:** use the app's current price/quote fields and current platform terms; the taxonomy's `typicalRateUgx` is not a guaranteed or legally approved price. State what is included, excluded, supplied by whom, estimated timing and how a variation is agreed. Get affirmative customer agreement before a change. Do not begin disputed extra work, misstate escrow or claim money is released before the server shows it. Keep receipts/evidence through approved systems; never ask for PIN/OTP or payment credentials.
- **Kampala example:** a move-in clean discovers a stained mattress not included in the request. Stop, explain the scope difference and obtain a new accepted quote before touching it; if no agreement, complete only the agreed areas.
- **Exercise:** prepare a sample quote with labour, listed supplies, limits, time window, change procedure and cancellation explanation.
- **Assessment:** Q1: “A worker buys an unapproved product and wants to add its cost after work begins. Is that acceptable?” **Answer: No; only approved, agreed charges and changes are allowed.** Q2 (critical): “A screen says ‘pending’. Can you tell the customer payment is completed?” **Answer: No; report only the verified state shown by the system.**
- **Pass:** meet Layer A draft rule; the quote contains no hidden charge or unapproved scope.

### A5. Work quality and professional responsibility — 45 minutes

- **Objectives:** use a checklist; protect the customer and property; recognize defects and limits; report damage honestly; close work transparently.
- **Teaching content:** prepare the work area; use the service-specific safe sequence; verify the result against agreed scope; clean up tools/waste appropriately; show the customer the relevant result without claiming more than was done. Stop and disclose damage, mistakes or incomplete tasks promptly. Do not conceal defects, substitute a material without consent, or make unsupported “sterile”, “medical”, “waterproof”, “guaranteed” or “fully secure” claims.
- **Kampala example:** after vacuuming a car interior, a worker notices a pre-existing crack near a console. Do not press, remove or hide it; document it through the approved channel and tell the customer before continuing near it.
- **Exercise:** inspect a mock room/car/tool setup using a “before / during / after” checklist and identify a quality issue and a safety stop.
- **Assessment:** Q1 (critical): “You accidentally mark a surface. What should you do?” **Answer: Stop, protect it from further damage, disclose and report immediately.** Q2 (critical): “Does completing a checklist permit a claim that pests or germs are eliminated?” **Answer: No, only state the work actually completed and product claims authorized by the label.**
- **Pass:** meet Layer A draft rule; no concealed damage or unsupported claim in the exercise.

### A6. Using the Skills Exchange application — 45 minutes

- **Objectives:** navigate service selection, job details, quote, messages, status, help and reporting; protect account credentials and private data.
- **Teaching content:** verify the selected service ID/name and scope; use the current app for messages/quotes/status; distinguish local study notes from server training observations; never share account password, PIN, OTP, identity images or another person's data; report errors through approved support. Do not use a screenshot as proof of server status when the app has an authoritative refreshed state.
- **Kampala example:** a low-connectivity session shows a spinner after submitting a quote. The worker does not send a second contradictory price or claim it was accepted; refresh the same request or contact support as the app instructs.
- **Exercise:** in a test account, find the service name, read a sample job, submit a draft quote, locate the status and report a mock safety issue without exposing a real customer's data.
- **Assessment:** Q1 (critical): “Can a local module tick grant training completion?” **Answer: No; it is a study note.** Q2 (critical): “A caller asks for an OTP to ‘fix’ a quote. What do you do?” **Answer: Never share it; stop and report the contact as possible fraud.**
- **Pass:** meet Layer A draft rule; demonstrate correct account, quote and report navigation.

### A7. Payments, cancellations, disputes and reporting problems — 60 minutes

- **Objectives:** explain only the current documented payment state; use approved cancellation/dispute/report tools; preserve facts; avoid unsafe work under a payment dispute.
- **Teaching content:** read and follow current platform payment terms; do not promise release/refund; do not handle customer PINs/OTPs; do not ask for an off-record transfer as a condition of safety. If a customer cancels or disputes, pause the affected work, protect people/property, record what has happened and use the relevant app flow. Report hazards, harassment, suspected fraud, damage, near misses or inability to complete. Emergency services/approved support take priority over app completion.
- **Kampala example:** after heavy rain, a customer says a garden service should continue beside a waterlogged electrical cord. The worker stops, moves clear without touching the cord, alerts the customer and reports the hazard; a quote or payment does not override safety.
- **Exercise:** choose the right response for “customer cancels”, “payment pending”, “property damage”, “harassment” and “immediate danger”.
- **Assessment:** Q1 (critical): “Does a customer dispute authorize the worker to continue an unsafe task?” **Answer: No; stop work and follow safety/reporting steps.** Q2 (critical): “How do you prove payment?” **Answer: Use the app's verified state/receipt, not a copied message or credential request.**
- **Pass:** meet Layer A draft rule; correct all safety/fraud critical items.

### A8. Reviews, accountability and worker responsibilities — 45 minutes

- **Objectives:** understand honest reviews and feedback; respond constructively; know that training, identity, credentials and activation are separate; use an appeal/correction path.
- **Teaching content:** do not buy, demand, threaten or retaliate over reviews. Do not fabricate jobs, credentials, attendance, photographs or customer endorsements. A review is feedback, not evidence of a licence. Keep service-specific scope current; report a change in ability or equipment. Accept a changes-required decision as a request for correction, not a pass; request clarification and use the approved retake/appeal process. An internal course is not a government award.
- **Kampala example:** a customer gives a low rating because an event video was late. Worker records the timeline and transport delay honestly; does not ask the customer to delete feedback in exchange for a discount.
- **Exercise:** respond to sample fair feedback, an inaccurate review and a changes-required assessment decision using factual, respectful language.
- **Assessment:** Q1 (critical): “Does an excellent review waive a failed critical safety item?” **Answer: No.** Q2 (critical): “Does a programme completion record activate the worker?” **Answer: No; final activation is a separate administrator decision and separate system gate.**
- **Pass:** meet Layer A draft rule; no pressure, retaliation or false evidence in role-play.

## 4. Layer B — Safety and customer protection

**Layer B pass rule (proposal):** attend and participate in every B module; meet the provisional 80% knowledge threshold on each module separately; answer every explicitly marked critical item correctly; and pass each module’s relevant observed drill/teach-back using the common Layer B practical rubric. Each listed critical rule/checkpoint is a separate binary gate; a high score or another module’s result cannot compensate. See the assessment-standard draft for scoring and remediation. The thresholds and checkpoint map require owner approval.

### B1. Personal safety — 45 minutes

- **Lesson:** plan arrival/departure; share the approved appointment/check-in details; keep a charged phone; retain a clear exit; avoid carrying unnecessary cash; assess weather, traffic, lighting, animals, crowd and access; stop if threatened, isolated, impaired or pressured into an unknown task. Use only approved check-in/support procedures. Do not enter a scene of violence or try to rescue someone from a dangerous electrical, fire, chemical, height or confined-space hazard.
- **Example/exercise:** role-play a worker arriving at a compound and finding an unfamiliar person insisting they enter a closed outbuilding. Identify the stop, safe exit, customer confirmation and report path.
- **Assessment:** Q1 (critical): “A customer threatens you but says the quote is paid. Do you stay?” **Answer: No.** Move to safety, contact emergency/support channels and report; payment never requires exposure. Q2 (critical): “A storm or unsafe access develops mid-job. What is the correct action?” **Answer: Pause, make the area safe without taking new risk, tell the customer and reschedule/report.**
- **Critical rule:** no revenue or schedule target overrides immediate personal safety. **Pass:** all critical items right plus successful safe-exit role-play.

### B2. Customer safety and property protection — 45 minutes

- **Lesson:** control slip/trip hazards; isolate tools/heat/chemicals; keep children, pets and bystanders away; protect surfaces and valuables; ask before moving items; use barriers/signage appropriate to the task; never leave a hazard unattended; disclose damage. Keep exits accessible and waste contained.
- **Example/exercise:** set up a mock cleaning station in a small apartment kitchen, cord and wet-floor markers; ask a learner to point out unsafe placements and explain how to protect an occupied walkway.
- **Assessment:** Q1 (critical): “A wet floor is in a route used by an older resident. What must happen before continuing?” **Answer: isolate/mark the area, provide a safe alternate path or pause until safe.** Q2 (critical): “You see a loose electrical cable beside water. Can you step over it and continue?” **Answer: No; stop and avoid contact, notify and escalate.**
- **Critical rule:** do not create or knowingly leave a hazard. **Pass:** all critical answers right and area set-up passes checklist.

### B3. Professional boundaries and harassment prevention — 45 minutes

- **Lesson:** seek informed consent before contact, photography, personal questions, entering private spaces or handling belongings. Keep conversation and physical contact within the service; respect refusal; do not harass, discriminate, threaten, make sexual remarks, solicit dates or retaliate. Use approved channels and report harassment from either party. A service like hair styling or makeup requires explicit agreement on each contact/area and a stop signal.
- **Example/exercise:** customer changes their mind about a makeup step; learner must stop, confirm, record the new scope and not argue.
- **Assessment:** Q1 (critical): “The customer withdraws consent to a step after work begins. Continue because it was in the quote?” **Answer: No; stop that step, clarify and use the change process.** Q2 (critical): “A worker is harassed. Should they finish first and report later?” **Answer: Not if safety/boundaries are at risk; they may stop/leave and use the safety path.**
- **Critical rule:** no coercive, sexual or retaliatory conduct; consent can be withdrawn. **Pass:** critical responses and role-play demonstrate boundaries.

### B4. Emergency response and incident reporting — 60 minutes

- **Lesson:** recognize fire, shock risk, chemical exposure, serious injury, threat, traffic danger and missing child concerns; stop work; do not approach an uncontrolled hazard; alert affected people if safe; contact local emergency services and the platform's approved safety contact; follow dispatcher instructions; provide only first aid within current training; preserve facts and report near misses. Do not promise confidentiality you cannot guarantee.
- **Example/exercise:** a cleaner finds an unknown liquid and a strong odor in a locked store room. Keep people away, do not smell/touch/mix it, alert the customer and contact the approved safety channel.
- **Assessment:** Q1 (critical): “An unknown chemical spills. Should you wipe it with another cleaner?” **Answer: No.** Isolate, warn, avoid contact/inhalation and call the proper response channel. Q2 (critical): “A worker sees a crash outside the home while carrying tools. Should they enter traffic to help?” **Answer: No; call emergency services and assist only from a safe place within competence.**
- **Critical rule:** never enter or create an uncontrolled rescue hazard. **Pass:** critical answers all correct and scenario sequence completed.

### B5. Customer privacy and personal information — 45 minutes

- **Lesson:** collect/see only information needed for the agreed service; do not copy identity documents, payment credentials, home layouts, private messages or device contents; no photo/video without explicit consent and purpose; protect keys, access codes, Wi-Fi credentials, camera/media files and customer addresses; transfer only via approved secure workflow; return/delete temporary copies under an approved retention policy. Do not use a customer's image as a portfolio without permission.
- **Example/exercise:** a worker uses a customer's Wi-Fi to set up a camera and sees a password card. They must not photograph or retain it, and must have the customer enter credentials themselves if possible.
- **Assessment:** Q1 (critical): “May a worker save a customer's door code in personal notes for a later visit?” **Answer: No, unless an explicitly approved secure access process exists and the customer consents.** Q2 (critical): “May the photographer post an event image by default?” **Answer: No; obtain and record the required subject/client/venue permission first.**
- **Critical rule:** no unauthorized capture, retention or disclosure. **Pass:** all critical responses correct.

### B6. Fraud prevention and trust — 45 minutes

- **Lesson:** use the authenticated app/status as source of truth; never share password, OTP, PIN or payment authorization; beware of “support” asking for a code, counterfeit proof of payment, fake cancellation/refund links, overpayment/refund requests and pressure to leave the documented flow. Verify a changed address or payer through the approved app. Report suspected fraud and preserve the original message without forwarding private data publicly.
- **Example/exercise:** a purported payment agent sends a screenshot and asks for a worker's PIN to release escrow. Learner refuses, does not click links and reports it.
- **Assessment:** Q1 (critical): “A caller says giving an OTP will unlock your earnings. What do you do?” **Answer: Never share it; end the exchange and report.** Q2 (critical): “A screenshot conflicts with the app's pending status. Which is proof?” **Answer: The verified server/app state, not the screenshot.**
- **Critical rule:** no credential sharing, counterfeit evidence or off-record status claims. **Pass:** all critical questions right.

### B7. Working in customers' homes — 60 minutes

- **Lesson:** confirm the address, authorized contact, service rooms and access; keep exits clear; tell the customer before entering/closing a room; do not handle cash, medication, weapons, intimate items or private documents; never leave children or vulnerable people in your care unless a separately approved service and safeguarding process covers it; keep tools away from residents; do not enter roofs, tanks, crawlspaces or locked areas under the P0 modules. Leave keys/codes only through approved return procedure.
- **Example/exercise:** at a Kampala apartment, a resident asks a cleaner to move a large gas cylinder and clean behind it. Learner explains they will not move/handle it, keeps the area clear and asks the resident to arrange a qualified person.
- **Assessment:** Q1 (critical): “May a worker look through drawers to find cleaning supplies?” **Answer: No; ask the customer to provide/identify supplies.** Q2 (critical): “A child is left alone while a tutor/photographer is expected. What do you do?” **Answer: Do not begin an unsupervised child-facing session; use the safeguarding/escalation procedure.**
- **Critical rule:** no unauthorized access, child supervision or intimate/personal-care task. **Pass:** role-play keeps the worker/customer exit and property boundary safe.

### B8. Handling vulnerable customers — 45 minutes

- **Lesson:** use respectful, plain communication; ask the person who has authority to consent, not assume from age, disability, language or appearance; do not pressure, isolate, take money or make medical/legal decisions; involve an authorized support person where required by approved policy; report exploitation, distress or safeguarding concerns to the designated channel. Protect privacy and dignity.
- **Example/exercise:** an older customer appears confused about a quote while a relative answers for them. Learner pauses, explains in an accessible way and seeks the approved authorized-contact process without coercion.
- **Assessment:** Q1 (critical): “The customer appears confused. Can you treat silence as consent?” **Answer: No; pause and obtain clear, appropriate authorization or decline.** Q2 (critical): “A child asks the worker to keep a troubling secret. What should happen?” **Answer: Do not promise secrecy; follow the approved safeguarding reporting route and avoid investigating alone.**
- **Critical rule:** no exploitation, coercion or unapproved care of a vulnerable person. **Pass:** answers and safeguarding scenario meet standard.

### B9. Recognising work outside one's competence — 45 minutes

- **Lesson:** check the module scope, personal skill, tools and current condition before acceptance and again on site; identify when diagnosis is uncertain; stop at electrical, structural, medical, chemical, vehicle-safety, pest, biological or height hazards not covered by the exact service; give a neutral explanation and referral suggestion without representing another person's qualification. Do not use a customer request or high rating as proof of competence.
- **Example/exercise:** a garden worker finds an unknown vine and a buried cable marker while weeding. Stop digging, preserve distance, ask the customer to arrange suitable identification/utility clearance.
- **Assessment:** Q1 (critical): “You are trained to wash a car but the customer asks you to remove an airbag-equipped seat to clean below it. Continue?” **Answer: No; that is outside scope and may affect safety systems.** Q2 (critical): “A cleaner sees suspected mold/contamination. What happens?” **Answer: Stop the affected area and refer to a competent specialist under the approved process.**
- **Critical rule:** no untrained diagnosis or task substitution. **Pass:** all critical answers right.

### B10. Refusing unsafe or unlawful work — 45 minutes

- **Lesson:** refusal is a professional control, not misconduct. Stop or decline when the requested work is unlawful, unconsented, hazardous, outside qualification, involves unknown substances, bypasses guards/PPE, requires falsifying records, or creates risk to a child/customer/worker. Explain briefly, leave safely, record/report. Escalate legal uncertainty rather than assert a law. Do not accept a customer promise to “take responsibility” as a safety waiver.
- **Example/exercise:** a client asks a worker to pour an unlabeled chemical into a garden bed, or to take a hidden photo of a neighbour. Worker refuses, avoids handling the chemical/data and reports the request.
- **Assessment:** Q1 (critical): “Customer signs a waiver for unsafe work. May you continue?” **Answer: No; a waiver does not make an unsafe or unauthorized task acceptable.** Q2 (critical): “The task appears unlawful but the worker is unsure. What do they say?” **Answer: Pause/refuse pending authorized legal/safety review; do not invent a legal conclusion or perform it.**
- **Critical rule:** never falsify, bypass a safety control or continue because of payment pressure. **Pass:** every critical item correct and refusal role-play is safe and respectful.

## 5. Layer C — Service-specific modules for all 14 P0 services

**Common service-module rule:** each course is a separate worker–service record; no family-level substitution is allowed. Module content, question keys and rubrics below are draft teaching material, not a production question bank. The proposed pass is (i) attend and participate in the assigned module, (ii) meet the provisional 80% knowledge threshold for that module, (iii) pass the service practical at the proposed threshold, (iv) pass every marked critical knowledge item and binary practical checkpoint, and (v) complete a separate administrator review. Every bullet in a module’s `Critical failures` list must be mapped to an individually recorded binary practical checkpoint before assessment; a broad rubric score cannot replace that checkpoint. Simulations must not expose anyone to live chemicals, sharps, biological waste, electricity, traffic, fire, vehicles or other uncontrolled hazards. An unresolved external/legal, safety, assessor, experience-evidence or records blocker means **do not activate that service**, not remove it from the design pool. The detailed proposed rules are in `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md`.

### C1. `srv_036` — Deep Home & Move-In Cleaning

- **Catalogue:** `Cleaning` → `Housekeeping`; source qualification `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 120 minutes.
- **Description/scope:** agreed, accessible, non-hazardous household cleaning—dusting, vacuuming, ordinary surfaces, floors, and normal kitchen/bathroom cleaning. Identify the exact rooms/surfaces and products before starting.
- **May accept:** routine dirt/grease and ordinary move-in dust in ventilated rooms with labelled, approved consumer products and customer-authorized access.
- **Must refuse/refer:** needles/sharps, human/animal waste, sewage, substantial mold, unknown powders/liquids, pest infestation, suspected asbestos/lead or other hazardous residues, medical/biohazard cleaning, high-window/roof work, moving heavy appliances, electrical repair, mixing chemicals or a request to claim sterilization without an approved product/process.
- **Knowledge/skills:** read label and dilution; never mix products; use clean-to-dirty and high-to-low order; separate cloths for bathroom/kitchen; test a hidden surface; ventilate; control wet floors; lift safely; leave the room secure.
- **Tools/PPE:** labelled spray bottles only if approved and labelled, measured product, microfiber cloths, mop, bucket, vacuum with intact cord/guard, gloves, closed shoes, eye protection when label/task requires. No unlabelled decanting.
- **Customer/property protection:** pre-walk-through; ask about fragile/valuable items, pets, occupants, water/electricity access; do not open drawers or move heavy items; cover surfaces; no room photos without consent; mark wet areas and restore access.
- **Hazards/controls:** slips, fumes/skin exposure, dust/allergens, back strain, hidden sharps. Stop for unknown contamination, symptoms, missing labels, unsafe ventilation or obstructed exits.
- **Conduct/quality:** agree room checklist; check high-touch and visible surfaces; disclose any missed/blocked area; no “deep disinfected” claim without the specific approved process.
- **Common mistakes:** mixing bleach/acid/ammonia products; same cloth in toilet and kitchen; spraying electronics; wet floors without warning; promising mold removal; hiding a scratch.
- **Practical demonstration:** set up an area; inspect product labels; make a two-room plan; demonstrate bathroom-to-general-area cloth segregation, spot test, top-to-bottom clean, wet-floor marker and customer handover; simulate refusal of a sharps/unknown spill.
- **Assessment with answer key:** Q1 (critical): “A label is missing but the bottle smells familiar; can you use it?” **No**—contents and dilution are unknown. Q2 (critical): “The customer asks to mix two cleaners to save time.” **Refuse**—mixtures can release harmful vapour or react. Q3 (critical): “A room is locked and not in scope.” **Do not enter**; confirm through the customer and record the exclusion.
- **Critical failures:** chemical mixing; handling sharps/biological waste without an approved specialist protocol; unauthorized entry; leaving wet-floor exposure unmarked; concealing damage.
- **Practical rubric (100):** scope/consent 20; hazard/product label and segregation 25; cleaning sequence/surface care 20; PPE/floor/access control 20; closeout/honest reporting 15. Any critical failure overrides score.
- **Credential/evidence:** preserve `EXPERIENCE`; the field is not proof. Proposed evidence: administrator inspects a relevant work sample/reference if the owner adopts it, plus attendance, quiz record and observed demo checklist. No current family-key platform licence gate; confirm locally whether any product use, waste handling or business/site requirement applies.
- **Must not activate for this service when:** no approved chemical/scope list, no safe waste/refusal procedure, failed practical/critical item, experience disposition unresolved, required external credential/legal approval unresolved, or no separate service-specific approved record. This remains a P0 design candidate.

### C2. `srv_037` — Routine Domestic House Cleaning

- **Catalogue:** `Cleaning` → `Housekeeping`; `EXPERIENCE`; audit proposal R1. **Proposed contact time:** 90 minutes.
- **Description/scope:** routine agreed household cleaning: dust, sweep/vacuum, mop, wipe reachable ordinary surfaces and tidy only where requested. No specialty decontamination or deep-clean claims.
- **May accept:** a defined room/area and normal household soil using labelled household products and accessible equipment.
- **Must refuse/refer:** sharps, bodily waste, sewage, pests, mold remediation, unknown substances, ladder/high-window work, moving heavy furniture/appliances, unapproved chemicals, intimate care or unlisted rooms.
- **Knowledge/skills:** ask which rooms; protect belongings; use clean cloths and safe sequence; recognize fragile surfaces; cord/wet-floor management; communicate unfinished/blocked work.
- **Tools/PPE:** broom, mop, vacuum, cloths, measured labelled cleaner, gloves and closed non-slip shoes; eye protection when label requires.
- **Customer/property protection:** consent for room entry and item movement; keep keys/access codes out of personal notes; separate customer belongings from waste; do not discard items without explicit permission.
- **Hazards/controls:** slips, trip cords, chemical exposure, strain, pets/children. Pause if people cannot be kept out of a wet or active work area.
- **Conduct/quality:** follow agreed checklist; do not expand to windows/roof or organize documents/medication; final walk-through and factual handover.
- **Common mistakes:** assuming “routine clean” includes every room; using too much product; moving valuables; leaving wet floor; disposing of something because it looks like rubbish.
- **Practical demonstration:** plan and complete one mock room with a customer checklist; demonstrate cloth separation, safe vacuum cord path, wet-floor marker, consent request before moving a bag, and closeout.
- **Assessment:** Q1 (critical): “A closed bedroom is not on the list. Enter?” **No**; obtain specific consent and revise scope. Q2 (critical): “A medicine bottle is on a surface. Should the worker move or sort it?” **No**; leave it undisturbed and ask the customer. Q3 (critical): “A floor is still wet at handover.” **Keep it isolated and tell the customer until safe/dry.**
- **Critical failures:** unauthorized room entry; disposing/moving sensitive property without consent; leaving an unmarked wet hazard; claiming an area was cleaned when it was not.
- **Practical rubric (100):** scope/checklist 20; safe sequence 20; property/privacy 20; cord/floor/pet/occupant controls 20; inspection and truthful handover 20.
- **Credential/evidence:** `EXPERIENCE` is catalog metadata only. Proposed administrator evidence: attendance, sample/reference or documented equivalent selected by owner, and observed routine-room checklist. Current platform family gate: none. Verify any local chemical-handling or business conditions; do not assert a legal exemption.
- **Must not activate:** failed practical/critical item; scope expands beyond routine cleaning; experience-evidence method, assessor or safe product list not approved; any applicable local condition unresolved.

### C3. `srv_044` — Hand Washing & Line Drying

- **Catalogue:** `Cleaning` → `Laundry`; `EXPERIENCE`; audit proposal R1. **Proposed contact time:** 75 minutes.
- **Description/scope:** hand-wash and line-dry agreed ordinary clothing/household fabric, sorted by customer instructions and garment-care label.
- **May accept:** ordinary, non-contaminated items whose fabric and label can be identified and whose wash instructions are clear.
- **Must refuse/refer:** medical/chemical-contaminated laundry, sharps, suspected pests, dry-clean-only items if no approved route, valuable/unlabelled fabric without customer decision, garments requiring solvent or specialist restoration.
- **Knowledge/skills:** sort colour/fabric; measure labelled detergent; avoid excessive agitation; rinse; handle wet-load weight; clean work surface/basin; identify dye transfer and stop; line-dry with customer consent.
- **Tools/PPE:** clean basin/tub, measured detergent, gloves if product or contact requires, clean drying line/rack, closed shoes; no unlabeled stain solvent.
- **Customer/property protection:** count/list items with the customer; keep clean/dirty separate; do not search pockets; return money/objects found through agreed process, not keep or photograph; confirm where items may be dried.
- **Hazards/controls:** detergent exposure, slips, heavy wet textiles, colour bleed, contamination and wash-water disposal. Stop for unknown spill or suspected biological material. Use only a future owner-approved water source and wastewater route; do not discharge wash water to a drain, stormwater path, road or ground until the site-specific method is reviewed. If no approved route is available, defer the service.
- **Conduct/quality:** ask about fabric restrictions and desired finish; report stains not removed rather than over-treat; return items dry/organized as agreed.
- **Common mistakes:** mixing colours; using excessive detergent; stretching knitwear; leaving a wet walkway; promising stain removal.
- **Practical:** sort a mixed mock load by label; measure product; hand-wash/rinse a training fabric; hang to dry without obstructing an exit; demonstrate safe heavy-load handling.
- **Assessment:** Q1 (critical): “A garment says dry-clean only but no approved solvent service exists. What do you do?” **Do not hand-wash it**; ask the customer to choose an approved specialist. Q2: “A red garment has unknown dye transfer risk. Next?” **Test a hidden area only with permission or stop and explain; do not put the full load at risk.** Q3 (critical): “A wet bundle strains your back.” **Split the load or ask for safe assistance; do not lift beyond ability.**
- **Critical failures:** wash a known restricted item against instruction; mix unknown chemicals; expose clean items to contaminated materials; leave a slip hazard; continue lifting beyond safe capacity.
- **Practical rubric (100):** label/sort decisions 25; measured product/hygiene 20; safe wash/rinse technique 20; lift/dry-area safety 20; count/return/honest handover 15.
- **Credential/evidence:** source `EXPERIENCE`; admin inspects the agreed experience evidence plus practical. No platform family gate. Confirm local water/discharge and cleaning-product conditions before offering work; no legal finding made.
- **Must not activate:** inability to recognize/stop for care-label limits, failed critical item, no safe water/drying setup, experience disposition unresolved or local requirements unreviewed.

### C4. `srv_045` — Ironing & Wardrobe Organization

- **Catalogue:** `Cleaning` → `Laundry`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 90 minutes.
- **Description/scope:** iron agreed, labelled garments and arrange them in customer-selected wardrobe spaces. No tailoring, fabric restoration, dry-cleaning or personal-care service.
- **May accept:** garments with legible care instructions, a stable ironing surface and safe power access.
- **Must refuse/refer:** unknown/sensitive fabric with no safe instruction, damaged wiring/plug, wet garment near electrical equipment, clothing requiring specialist pressing, requests to sort private documents/medication, or any unsafe outlet.
- **Knowledge/skills:** set temperature from care label; test hidden area when appropriate; use steam only as intended; keep hot iron on stable rest; unplug/cool; manage cord; fold/hang without stretching; ask before moving items.
- **Tools/PPE:** intact iron, stable board/mat, clean cloth, hanger, good cable route; dry hands and closed shoes. No glove that can catch on the iron.
- **Customer/property protection:** count garments; agree closet sections; avoid looking through closed drawers; protect polished surfaces; do not photograph or disclose wardrobe contents.
- **Hazards/controls:** burns, fire, electrical fault, steam, falls from reaching, garment scorch. Stop if outlet/cord is hot, sparks, smells burnt or garment label is missing.
- **Conduct/quality:** explain what was not ironed and why; do not leave a hot iron or promise restoration.
- **Common mistakes:** high heat for speed; leave iron face-down; stretch wet garments; leave plugged in; put hot items in a pile.
- **Practical:** inspect the iron/cord; set up a clear work area; choose temperature from three labels; iron mock garments; safely rest/unplug/cool; fold/hang as requested.
- **Assessment:** Q1 (critical): “Care label is absent and fabric is unknown. Use maximum heat?” **No**; ask the owner, test only with approval or decline. Q2 (critical): “A phone rings while iron is hot. Can you leave it unattended?” **No**; turn it off, unplug only if the plug and surrounding area are visibly safe to approach, and secure it before leaving. Q3 (critical): “An outlet sparks.” **Stop and step away; do not touch the outlet, plug, cord or appliance or try to unplug it. Keep others away, notify the customer and use the owner-approved safety response; only a qualified person may assess the outlet before work resumes.**
- **Critical failures:** unattended hot iron, continued use of damaged electrical equipment, knowingly applying unsafe heat, leaving heat source accessible to child.
- **Practical rubric (100):** equipment inspection 20; garment-label/temperature decisions 25; safe ironing 20; cord/heat control 20; wardrobe/property handover 15.
- **Credential/evidence:** `EXPERIENCE`; inspect owner-approved experience evidence and practical checklist. No platform family gate. Verify local electrical/safety and business rules; no claim that no credential is required.
- **Must not activate:** equipment inspection fails; critical burn/fire/electrical miss; service boundaries and experience evidence unresolved; any local requirement remains unverified.

### C5. `srv_046` — Shoe & Sneaker Deep Care Cleaning

- **Catalogue:** `Cleaning` → `Laundry`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 90 minutes.
- **Description/scope:** surface clean, brush, wipe and dry ordinary footwear using material-compatible labelled products. No shoe repair, recolouring, sole replacement, chemical stripping or authenticity claim.
- **May accept:** identified leather/canvas/synthetic footwear after a customer-approved spot test and clear treatment plan.
- **Must refuse/refer:** unknown exotic/valuable material, severe mold/body-fluid contamination, unknown chemical/solvent use, damaged electrical wearable/LED shoe, structural repair, or customer request to guarantee restoration.
- **Knowledge/skills:** identify material; remove loose soil gently; select brush/cloth; mix only labelled product; spot-test inconspicuously; use minimal liquid; air-dry away from heat; describe limits.
- **Tools/PPE:** soft/stiff brushes used for distinct tasks, microfiber, labelled small-amount cleaner, gloves where label requires, ventilated work surface; avoid unlabelled solvent and open flame/heat gun.
- **Customer/property protection:** photograph only with consent; note pre-existing wear; pair/label shoes; keep personal items and laces together; avoid floor staining and water runoff.
- **Hazards/controls:** chemicals, fumes, slips, delicate dye/adhesives and strain. Stop if colour transfers unexpectedly or label is unclear.
- **Conduct/quality:** explain before/after limitations; do not claim brand authentication or “new” condition.
- **Common mistakes:** soaking leather, aggressive abrasive on finish, mixing household cleaners, direct high heat, switching left/right pair.
- **Practical:** identify three sample materials; choose product; perform a hidden spot test; clean one panel; dry/inspect; pair and hand over with honest condition note.
- **Assessment:** Q1 (critical): “The hidden test removes dye. Continue on the whole shoe?” **No; stop and tell the customer.** Q2 (critical): “Can bleach and another cleaner be mixed for a stain?” **No; never mix products.** Q3 (critical): “A shoe has severe unknown mold.” **Do not brush, bag, carry or treat it. Keep people away at a safe distance and defer until a competent specialist and waste pathway are named and approved; do not imply that such a route currently exists.**
- **Critical failures:** use a product after an adverse spot test; mix products or use an unlabelled solvent; expose people to avoidable fumes or mold dust by brushing contaminated footwear; conceal damage.
- **Practical rubric (100):** material identification 20; product/label/spot test 25; gentle cleaning technique 20; ventilation/PPE/cleanup 15; pairing/condition handover 20.
- **Credential/evidence:** `EXPERIENCE`; inspect relevant sample/reference under owner-approved policy and demo. No platform family gate. Confirm any chemical/solvent/local trading conditions; no legal determination.
- **Must not activate:** no safe product list/material boundary, critical fail, inability to recognize stop/referral, experience evidence disposition or applicable legal review unresolved.

### C6. `srv_050` — Garden Bed Planting & Weed Control

- **Catalogue:** `Cleaning` → `Gardening`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 120 minutes.
- **Description/scope:** manual planting, hand weeding, soil loosening within a shallow approved bed and customer-directed mulch/compost placement. Draft launch boundary excludes chemical weed/pest treatment, powered cutting, tree work and digging near unknown services.
- **May accept:** a marked garden bed with permission, known planting plan/materials and visible safe ground conditions.
- **Must refuse/refer:** pesticide/herbicide application, unknown/poisonous plant handling, suspected buried utility/water/electric line, deep excavation, tree/hedge cutting, invasive-species control requiring chemical/authority review, animal waste/sharps, unsafe slope or heat illness symptoms.
- **Knowledge/skills:** confirm plants to retain/remove; identify uncertainty; use hand tools with safe spacing; avoid damaging roots/irrigation; soil handling, hand hygiene, manual load limits and safe waste bagging.
- **Tools/PPE:** hand trowel, hand fork, gloves, closed shoes, eye protection for dusty work, sun/rain protection and water breaks; no chemical sprayer, powered trimmer or machete in this draft scope.
- **Customer/property protection:** map bed edges; identify irrigation and ornaments; ask before moving pots; keep tools away from children/pets; avoid tracking soil into home; dispose only in agreed waste stream.
- **Hazards/controls:** cuts, allergens, insects, heat, strain, unknown plants, buried services and runoff. Stop if plant identity or subsurface condition is uncertain.
- **Conduct/quality:** preserve named plants, follow spacing/depth instructions, leave paths clear and report any accidental root/line damage immediately.
- **Common mistakes:** removing a desirable plant as a weed; digging before utility check; applying chemicals without scope; leaving sharp tools; planting a species without customer approval.
- **Practical:** mark an agreed bed; identify retained plants; demonstrate safe hand tool technique; plant a sample; remove a known harmless weed; bag waste and check child/pet access.
- **Assessment:** Q1 (critical): “You find a cable/pipe marker where the customer asks you to dig.” **Stop digging and obtain competent clearance.** Q2 (critical): “Can the worker spray an unlabelled weed killer?” **No; no chemical application in this course.** Q3 (critical): “A plant cannot be identified safely.” **Leave it undisturbed and refer/ask an expert.**
- **Critical failures:** unapproved pesticide/herbicide, digging into unknown service area, cutting unknown plant, leaving sharp tools accessible.
- **Practical rubric (100):** scope/retained-plant confirmation 20; plant/ground hazard recognition 25; hand-tool use/PPE 20; planting/weeding quality 20; cleanup/reporting 15.
- **Credential/evidence:** `EXPERIENCE`; inspect owner-approved work sample/reference plus demo. No platform family gate. Verify local rules for plant/weed disposal, water runoff and any proposed chemical use with competent local authority; chemicals remain excluded until separately approved.
- **Must not activate:** no confirmed manual-only scope, unsafe plant/service boundary, critical failure, missing experience/practical evidence, or any applicable local environmental/legal issue unresolved.

### C7. `srv_051` — Compound Leaf Raking & Sweeping

- **Catalogue:** `Cleaning` → `Gardening`; `EXPERIENCE`; audit proposal R1. **Proposed contact time:** 75 minutes.
- **Description/scope:** hand-rake/sweep visible dry leaves and ordinary loose yard debris in a customer-authorized compound; bag/stack only where agreed.
- **May accept:** light manual collection in a clear, walkable ground-level area.
- **Must refuse/refer:** burning, chemical spraying, power-blower/chainsaw/tree work, sharps, animal/human waste, suspected hazardous material, roof/gutter work, roadside/traffic exposure or heavy wet debris beyond safe lifting.
- **Knowledge/skills:** inspect area first; separate visible ordinary leaves from unknown waste; use ergonomic rake/broom; maintain pedestrian route; avoid storm drains and planted beds; bag safely.
- **Tools/PPE:** hand rake/broom, bags, gloves, closed shoes, eye protection/dust mask when dusty; no flame or powered tool in initial scope.
- **Customer/property protection:** mark work boundary; keep exit and drain openings safe; protect plants/vehicles; ask before moving pots or property; do not dump waste onto street/waterway.
- **Hazards/controls:** dust, insects, cuts, heat, slips, lifting, traffic and hidden sharps. Stop for unknown waste or unsafe roadside access.
- **Conduct/quality:** leave paths clear; do not burn leaves or claim hazardous waste removed.
- **Common mistakes:** rake debris into drains; collect sharps bare-handed; block doorway; leave bags unstable or in traffic.
- **Practical:** survey a mock compound, mark exclusions, rake/bag leaves, keep walkway open and report a simulated sharp object without touching it.
- **Assessment:** Q1 (critical): “A syringe is under leaves. Pick it up with gloves?” **No. Do not touch, bag, move or transport it; keep people/pets away and defer. If no owner-approved hazardous-waste contact route is available, do not collect it.** Q2 (critical): “Can leaves be burned to finish sooner?” **No; burning is outside scope and creates fire/smoke risk.** Q3 (critical): “A wet heavy pile is too heavy.” **Divide it or stop/ask for safe assistance; do not lift beyond your ability.**
- **Critical failures:** bare-hand or otherwise unauthorized sharp handling; burning; dumping to drain/roadway; leaving a blocked exit; continuing to lift beyond safe capacity.
- **Practical rubric (100):** site/hazard survey 25; safe hand-tool use 20; walkway/plant/property protection 20; bagging/disposal 20; stop/report/handover 15.
- **Credential/evidence:** `EXPERIENCE`; sample/reference under owner-approved policy plus demo. No platform family gate. Verify local waste-disposal and any fire restrictions with the relevant local authority; no claim made here.
- **Must not activate:** no safe disposal channel, unresolved waste/fire rules, critical fail, no observed practical or no service-specific result.

### C8. `srv_102` — Mobile Car Foam Wash & Vacuum

- **Catalogue:** `Automotive` → `AutoDetailing`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 120 minutes.
- **Description/scope:** exterior foam wash/rinse/dry and interior vacuum in a stationary, authorized, designated safe parking/wash area. No vehicle operation, engine bay cleaning, mechanical repair, wheel removal, high-pressure blasting or paint correction. Do not move, unbuckle, remove, reinstall or clean under a child restraint or seat, and do not disturb seat-belt, airbag/SRS or other safety systems.
- **May accept:** an accessible parked vehicle with owner permission, safe water/power and approved low-pressure equipment/products.
- **Must refuse/refer:** active roadway, unsafe slope, leaking fuel, exposed wiring, hot engine, damaged paint that may worsen, biological contamination, any request to move/unbuckle/remove/reinstall a child restraint or seat, any airbag/SRS or electrical disassembly, engine cleaning, or a location without an owner-approved wastewater/runoff plan.
- **Knowledge/skills:** pre-inspect with owner; protect plates/sensitive items; use product dilution/spot test; wash top-down; avoid intake/electrical openings; vacuum dry loose material; safe cord/water separation; inspect and dry.
- **Tools/PPE:** labelled pH-appropriate car shampoo, wash mitts, microfiber, buckets, low-pressure hose/foam applicator, vacuum with sound cord, gloves, eye protection if splashing, closed non-slip shoes. No industrial pressure washer in the draft scope.
- **Customer/property protection:** customer keeps keys; confirm valuables are removed; document pre-existing damage only with consent; cover nearby property; keep water away from people/electricity; control runoff per approved local procedure; never enter/drive vehicle.
- **Hazards/controls:** moving traffic, slips, chemical splash, electrical shock, paint damage, water runoff and heat. Do not wash until a safe site-specific water/runoff route and separated power/water setup are approved; do not discharge to a drain, stormwater path, road or ground unless the owner has confirmed the route is permitted. Stop if no safe bay/runoff control exists or the vehicle is unsafe.
- **Conduct/quality:** quote surfaces; avoid guaranteed stain removal; return keys only if customer voluntarily provided through approved process.
- **Common mistakes:** spraying into sensors/intakes, using dirty mitt on paint, vacuuming wet electrical items, moving vehicle, leaving chemical runoff or failing to report a scratch.
- **Practical:** site survey, pre-condition walkaround, dilute labelled product, foam/rinse a sample panel, dry without abrasive swirl, vacuum mock cabin and demonstrate electrical/water separation.
- **Assessment:** Q1 (critical): “Customer says to drive the car into a better spot.” **Decline; vehicle movement is outside scope.** Q2 (critical): “There is no authorized runoff location. Start washing?” **No; defer until safe/legal water controls exist.** Q3 (critical): “A new scratch appears during the pre-check.” **Record/report with consent before starting; do not conceal.**
- **Critical failures:** driving vehicle, washing in live traffic, spraying electrical/intake areas, unsafe electrical-water setup, unauthorized discharge, concealing damage.
- **Practical rubric (100):** safe-location/runoff survey 20; product/dilution and vehicle protection 20; wash/rinse/dry sequence 25; vacuum/cable safety 20; pre/post condition/customer handover 15.
- **Credential/evidence:** `EXPERIENCE`; administrator inspects sample/reference and practical. No platform family gate. Verify water-discharge, business/venue and environmental conditions with KCCA or competent authority/counsel as applicable; no legal determination.
- **Must not activate:** no approved wash-bay/runoff control, no safe equipment list, service scope or experience not verified, failed critical item, or local rules unresolved.

### C9. `srv_104` — Car Interior Deep Shampoo & Leather Care

- **Catalogue:** `Automotive` → `AutoDetailing`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 150 minutes.
- **Description/scope:** vacuum and surface-clean agreed seats, carpets and visible interior trim; spot shampoo approved fabric and apply material-compatible leather cleaner/conditioner per label. Do not move, unbuckle, remove, reinstall or clean under seats or child restraints; do not disconnect, alter or work on seat belts, airbags/SRS or any electrical/mechanical system.
- **May accept:** ordinary interior dirt with known material, safe ventilation and approved extraction equipment.
- **Must refuse/refer:** bodily fluids, sharps, extensive mold/pest contamination, unknown chemical, heavily soaked electronics, damaged airbag/SRS light, any request to move/unbuckle/remove/reinstall a seat or child restraint, any electrical/mechanical work, or a product that alters color/finish on test.
- **Knowledge/skills:** identify fabric/leather/vinyl; inspect hidden-area test; minimize moisture; avoid vents, sensors, screens, switches and restraint anchors; safe extractor operation; drying/ventilation; disclose stain limit.
- **Tools/PPE:** vacuum, soft brushes, labelled interior cleaner, spot-extractor only after training, microfiber, gloves, eye protection if label requires; adequate ventilation, no unlabelled fragrance/solvent.
- **Customer/property protection:** keys remain with owner; remove only agreed loose items; no access to glovebox/console/storage; protect electronics and personal papers; photograph only with permission.
- **Hazards/controls:** chemical fumes, electrical components, slipping when exiting, leather discoloration, mold/biohazard and wastewater. Stop for hidden wiring/airbag concerns or unknown contamination. Do not start without an owner-approved wastewater/runoff and safe drying plan; no drain, stormwater, road or ground discharge unless separately reviewed and authorized.
- **Conduct/quality:** test small area; get consent before stronger treatment; disclose drying time and remaining stains; do not claim allergen disinfection.
- **Common mistakes:** saturating foam, abrasive leather brush, spraying screens/airbags, using solvent on leather, removing a restraint, returning wet interior without warning.
- **Practical:** classify sample materials, read label, spot-test, vacuum a mock cabin, demonstrate controlled extraction on test fabric, protect controls and perform post-dry inspection.
- **Assessment:** Q1 (critical): “Can you unbolt a seat to reach under it?” **No; that may affect restraints/airbags and is outside scope.** Q2 (critical): “Test area loses dye. Continue?” **No; stop and disclose.** Q3 (critical): “A customer asks for a medical-grade allergen claim.” **Do not claim it; describe only the actual cleaning performed.**
- **Critical failures:** moving or disassembling seat/restraint/airbag/SRS components; using a product after an adverse test; saturating electrical controls; accepting biological waste without an approved specialty scope; making unsupported medical-grade/allergen-disinfection claims.
- **Practical rubric (100):** material/contamination boundary 20; label/spot test 20; controlled cleaning/extraction 25; electronics/restraint protection 20; drying/handover 15.
- **Credential/evidence:** `EXPERIENCE`; inspect approved sample/reference and service practical. No platform family gate. Verify local chemical, wastewater and business conditions; no legal conclusion.
- **Must not activate:** no approved product/equipment set, no contamination/referral protocol, unresolved external requirements, failed critical assessment or no per-service evidence record.

### C10. `srv_106` — Men's Doorstep Haircut & Beard Trim

- **Catalogue:** `Personal` → `BeautyGrooming`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 150 minutes.
- **Description/scope:** agreed adult haircut and beard trim using clean clipper/scissor techniques. This draft excludes straight-razor shaving, replaceable razor blades, chemical treatments, medical/skin treatment, invasive services and child-facing appointments. Do not add blade/sharps work unless a separate owner-approved scope, hygiene standard, competent assessor and safe waste route are established.
- **May accept:** a consenting adult client with agreed style, clear tools/skin condition and a clean ventilated work area.
- **Must refuse/refer:** open wounds, suspected contagious scalp/skin condition, severe irritation, request to diagnose/treat, unclean tools, intoxication/no clear consent, request for an unapproved razor/chemical/invasive procedure or a minor without an approved guardian/safeguarding protocol.
- **Knowledge/skills:** consultation and style confirmation; scalp/skin stop signs; hand/tool hygiene; clipper guard choice; safe cord placement; refuse/defer any straight-razor or blade request under this draft (no live blade handling); clean cape/neck strip; explain limits.
- **Tools/PPE:** cleaned/disinfected clipper/scissors/combs per approved product instructions, single-use items, washable cape, neck strip, hand hygiene supplies, closed shoes; gloves where exposure risk. No shared blade.
- **Customer/property protection:** ask about comfort, allergies and consent; use a clean drape; protect clothes/furniture/hair; no image of client without consent. No live single-use blade use or disposal is in this draft scope; do not handle, carry or dispose of used/found sharps. Use only inert props in a controlled refusal simulation until an approved waste route exists.
- **Hazards/controls:** cuts, infection transmission, electrical cords, product allergy, privacy/boundary issues. Stop on bleeding or distress; do not continue over objection.
- **Conduct/quality:** confirm length/style before each major cut; show mirror; invite correction; clean tools and work area between clients; no health claim.
- **Common mistakes:** accept a live blade/sharps task outside this scope; propose reuse of a single-use blade; double-dip or reuse a contaminated tool; cut without consultation; leave clipped hair in a walkway; claim to treat scalp disease.
- **Practical:** on mannequin only, perform hand hygiene, tool inspection, consultation/teach-back, guarded clipper blend, scissor control and cleanup/disinfection. Use an inert prop for sharps-recognition/refusal only; no live used blade or contaminated sharp is handled.
- **Assessment:** Q1 (critical): “A tool was used on another client and is visibly soiled. Use it after a quick wipe?” **No; follow the approved full cleaning/disinfection process or take it out of service.** Q2 (critical): “The client asks you to continue after saying ‘stop’.” **Stop immediately.** Q3 (critical): “A scalp lesion looks infected.” **Do not diagnose or work over it; pause and refer the client to an appropriate health professional.**
- **Critical failures:** use or handle a live/found blade or sharp within this draft scope; propose or carry out reuse of a single-use blade; perform service without consent; work over open/infected skin; continue after stop; fail the approved sanitation method or the stop/defer boundary for sharps. Test blade refusal with inert props only; do not place a live blade or contaminated sharp at the station. Live blade use/handling/disposal remains excluded unless a separately approved future scope, competent assessor and safe waste route are established.
- **Practical rubric (100):** consultation/consent 20; hygiene/tool prep 25; technique/guard control 25; comfort/property protection 15; cleanup/handover 15.
- **Credential/evidence:** preserve `EXPERIENCE`; inspect owner-approved relevant sample/reference and practical. No current platform family gate. Verify any local barber/sanitation/business permit or credential with Ugandan counsel/KCCA/competent authority; none is asserted here.
- **Must not activate:** no verified hygiene method, assessor cannot demonstrate technique, service-level credential/sanitation position unknown, failed critical item, or adult/guardian scope not approved.

### C11. `srv_107` — Women's Braiding, Dreadlocks & Weaving

- **Catalogue:** `Personal` → `BeautyGrooming`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 180 minutes.
- **Description/scope:** consultation, sectioning and non-invasive braiding/dreadlocking/weaving styles using agreed materials. Initial draft excludes relaxers, permanent dyes, scalp treatment, extensions involving unapproved adhesive/heat, cutting beyond agreed style and medical hair-loss treatment.
- **May accept:** a consenting adult client with agreed style, known products and comfortable chair/workspace; stop if pain, numbness or scalp reaction occurs.
- **Must refuse/refer:** scalp sores/infection, allergy symptoms, severe traction pain, request to diagnose hair loss, unknown chemical/adhesive, unsafe hot tools, no consent or a minor appointment without approved safeguarding/guardian rules.
- **Knowledge/skills:** scalp/texture consultation; tension management; sectioning; hygiene; product-label reading; safe tool handling; explain maintenance and limits without guarantees; break/comfort checks.
- **Tools/PPE:** clean combs, clips, scissors for trimming only if separately in scope, approved extension material, gloves if product label/contact requires, clean cape/cover and hand-hygiene supplies. No shared unclean comb/brush.
- **Customer/property protection:** discuss desired length, weight, maintenance, allergies and cost; protect clothing and surfaces; obtain consent before close-up photos; do not retain client images.
- **Hazards/controls:** traction/skin injury, allergic reaction, repetitive strain, heat, sharps and boundary/consent issues. Stop for burning, swelling, breathing difficulty or persistent pain and follow emergency referral.
- **Conduct/quality:** check tension throughout; ensure client can signal stop; do not promise growth/medical outcomes; explain material and removal limits.
- **Common mistakes:** overly tight roots; continuing despite pain; using an unknown product; sharing combs without sanitation; attaching weight beyond safe comfort.
- **Practical:** mannequin demo of consultation, parting, tension-controlled braid, material disclosure, clean tool transition and final tension check; role-play customer reports pain and worker stops safely.
- **Assessment:** Q1 (critical): “The client reports burning after product application. Continue to finish the style?” **No; stop exposure, follow product label/emergency response and refer as needed.** Q2 (critical): “Client says braids are painfully tight but wants the style done quickly.” **Reduce/stop and get renewed consent; do not continue painful tension.** Q3 (critical): “Can you promise a treatment cures hair loss?” **No; do not make medical claims.**
- **Critical failures:** continue with pain/allergic reaction; use unlabelled chemical/adhesive; reuse unclean tools; fail to obtain consent for service/photography; diagnose or promise a medical cure for hair loss.
- **Practical rubric (100):** consultation/product/scope 20; hygiene 20; sectioning/tension 30; ergonomics/comfort check 15; finish/instructions/cleanup 15.
- **Credential/evidence:** `EXPERIENCE`; approved portfolio/reference and observed mannequin practical. No platform family gate. Verify any local cosmetology/sanitation/business requirements; none is inferred from catalogue metadata.
- **Must not activate:** no approved product/technique boundary, no calibrated braiding assessor, unverified legal requirement, failed critical safety/consent item or no per-service approval.

### C12. `srv_109` — Bridal & Event Makeup Application

- **Catalogue:** `Personal` → `BeautyGrooming`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 150 minutes.
- **Description/scope:** non-invasive surface makeup for consenting adult clients for bridal/event use. Excludes permanent makeup, needles, skin treatment, medical/dermatological advice and unapproved lash/adhesive procedures.
- **May accept:** an adult client with agreed look, known products, clear ingredient/allergy discussion and hygienic application setup.
- **Must refuse/refer:** eye infection, open/irritated skin, known product reaction, request for diagnosis/treatment, unlabelled/expired product, permanent/needle procedure, non-consenting subject, or minor without approved guardian/photo policy.
- **Knowledge/skills:** sanitation and disposable applicators; hand hygiene; clean palette; ingredient/label disclosure; patch-test policy if approved; distinguish shared from single-use products; safe removal; consent before touch/photos.
- **Tools/PPE:** clean brushes/tools, single-use mascara/lip applicators, labelled in-date cosmetics, hand sanitizer/soap per approved policy, clean makeup surface, gloves only where appropriate; no re-dipping used applicator.
- **Customer/property protection:** client reviews products and style; protect clothing; no image/publication without consent; keep products closed and away from children; securely transport kit.
- **Hazards/controls:** infection cross-contamination, allergy, eye irritation, flammable aerosols, trip hazards, time pressure and privacy. Keep aerosol products away from ignition sources and use ventilation as the product label requires; stop on reaction, follow the label and owner-approved emergency response, and do not diagnose.
- **Conduct/quality:** confirm event timing, look and removal plan; disclose product limitations and ingredients; never represent a makeup effect as clinical treatment.
- **Common mistakes:** shared mascara wand; use expired product; skip consent; make allergy promises; continue through eye pain; publish client image by default.
- **Practical:** create hygienic kit station; identify in-date/labelled products; prepare model/mannequin; use single-use applicators; perform a timed look; clean station and demonstrate reaction/stop response.
- **Assessment:** Q1 (critical): “Can the same mascara wand touch multiple clients if wiped?” **No; use a clean disposable applicator and do not double-dip.** Q2 (critical): “Client's eye becomes painful/red. Finish the eye first?” **No; stop immediately and follow safe referral/emergency procedure.** Q3 (critical): “May a bridal photograph be posted to a portfolio automatically?” **No; obtain explicit permissions for the subject and any required client/venue rights.**
- **Critical failures:** cross-contamination, unlabelled/expired product, continuing during a reaction, unconsented touch/photo, offering permanent/medical procedure outside scope.
- **Practical rubric (100):** scope/consent/product check 20; hygiene/single-use technique 25; safe application 25; client comfort/reaction response 15; cleanup/privacy handover 15.
- **Credential/evidence:** `EXPERIENCE`; inspect owner-approved portfolio/reference and observed practical. No platform family gate. Legal/municipal sanitation, product and event requirements need local verification; none is asserted.
- **Must not activate:** no product/hygiene standard, no adult/guardian/consent policy, no trained assessor, unresolved legal requirement or critical fail.

### C13. `srv_122` — Event Photography & Portrait Shoots

- **Catalogue:** `Personal` → `CateringEvents`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 180 minutes.
- **Description/scope:** agreed still photography of consenting adult clients/event participants, delivery of agreed images and basic editing. Initial scope excludes minors, covert photography, restricted venues and publishing/marketing reuse without explicit permission.
- **May accept:** adult portrait/event work with written scope, venue permission where needed, informed image consent, safe location and defined file delivery/deletion plan.
- **Must refuse/refer:** non-consenting or covert subjects, private areas, restricted/unsafe venue, request to photograph minors without approved guardian/child-safeguarding procedure, stalking/surveillance, unauthorized access, or a request to publish images without rights.
- **Knowledge/skills:** shot list, consent, privacy, file security, composition/exposure, safe movement, battery/card management, realistic delivery timelines and deletion/retention instructions.
- **Tools/PPE:** camera/phone, lens, strap, spare charged batteries, storage media, tripod/flash only if safely placed; closed shoes, weather cover; no elevated/roof work or drone in this draft scope.
- **Customer/property protection:** confirm location/time and allowed shots; protect faces/addresses/valuables; never capture documents/screens; secure memory cards; share via approved private delivery, not public social by default.
- **Hazards/controls:** trip hazards from bags/tripods, crowd movement, privacy breach, battery/equipment theft, heat/weather and unsafe venue access. Keep exits/cables clear.
- **Conduct/quality:** ask before photographing bystanders; make no promise of “everyone captured”; maintain respectful posing directions; keep unselected images private and follow approved deletion schedule.
- **Common mistakes:** assuming event booking equals each person's consent; posting previews; leaving cards in public; photographing children/ID screens; blocking exits with a tripod.
- **Practical:** adult model/controlled group; confirm consent; make a 5-shot list; operate camera safely; select sample images; demonstrate secure transfer, access control and deletion/retention record.
- **Assessment:** Q1 (critical): “A guest asks not to be photographed. Do you include them in a group shot anyway?” **No; respect refusal and frame them out.** Q2 (critical): “May a worker post a bride's portrait because the event organizer booked them?” **No; verify the subject/client/venue permissions and purpose.** Q3 (critical): “A child enters the scene.” **Pause/reframe and do not capture or deliver an identifiable image under this adult-only draft scope. A guardian’s presence alone is not authorization; any future child-facing extension requires a separately approved safeguarding, consent, legal and course-version decision.**
- **Critical failures:** covert/non-consensual images, unauthorized child image, public posting/storage without permission, unsafe trip/egress setup, retaining files against approved policy.
- **Practical rubric (100):** consent/shot scope 25; safe venue/equipment setup 20; technical image quality 20; secure file handling 25; delivery/retention explanation 10.
- **Credential/evidence:** `EXPERIENCE`; inspect portfolio only with owners' consent and observed adult-model practical. No platform family gate. Legal review required for privacy, image rights, data retention, venue/municipal rules and any child-content exceptions.
- **Must not activate:** no privacy/consent/secure-transfer standard, no approved image-retention rule, no competent assessor, unresolved legal/venue conditions, or critical failure.

### C14. `srv_123` — Event Videography & Highlight Reel

- **Catalogue:** `Personal` → `CateringEvents`; `EXPERIENCE`; audit proposal R2. **Proposed contact time:** 210 minutes.
- **Description/scope:** agreed video capture/edit of consenting adult event participants with agreed audio/video deliverables. Initial scope excludes covert recording, minors, drones, unsafe elevated rigs, restricted venues and social publishing without explicit rights.
- **May accept:** adult event/portrait filming with a shot list, venue permission, camera/audio consent, safe cable/power setup and private delivery plan.
- **Must refuse/refer:** covert video/audio, non-consenting subject, minor without approved guardian/safeguarding process, venue ban, unsafe rig/roof/drone request, recording sensitive conversations or publishing without permission.
- **Knowledge/skills:** shot planning, frame/audio consent, mic placement without touching unconsented subject, stable camera operation, battery/heat/power, safe tripod/cable layout, backup and secure editing/delivery.
- **Tools/PPE:** camera, microphone, headphones, tripod/gimbal, batteries, card, cable covers and weather protection; closed shoes; no unsafe extension leads, drone or roof rig in draft scope.
- **Customer/property protection:** agree areas and no-film zones; warn that recording captures voices/backgrounds; protect venue/guest data; secure raw files; share only through approved restricted channel; document permitted reuse separately.
- **Hazards/controls:** trips, crowd movement, battery/electrical risk, privacy/audio capture, heat and theft. Keep walkways/exits clear; do not leave recording devices unattended in private areas.
- **Conduct/quality:** use a shot list, tell subjects when recording starts/stops, avoid misleading edits, deliver agreed format/time and preserve consent limitations through edit/export.
- **Common mistakes:** recording ambient conversations without notice; filming a child in background; placing cables across an exit; uploading raw footage publicly; assuming venue booking authorizes every subject.
- **Practical:** plan a 60-second adult-model scene; get consent; capture stable video and intelligible sample audio; mark no-film boundary; secure/transfer/edit a test clip; show deletion/retention record.
- **Assessment:** Q1 (critical): “Can a microphone record a conversation outside the requested shot because it is nearby?” **No; stop/disable audio capture and respect consent.** Q2 (critical): “The event organizer agrees but an adult subject refuses.” **Do not record or include that subject.** Q3 (critical): “A tripod blocks an exit.” **Move it before recording or abandon the angle.**
- **Critical failures:** covert audio/video, unapproved child capture, unsafe cable/rig placement, unauthorized upload, retention contrary to approved policy.
- **Practical rubric (100):** scope/consent/no-film zones 25; safe rig/cable/power 20; capture quality and shot list 20; secure data/backup/transfer 25; truthful edit/delivery 10.
- **Credential/evidence:** `EXPERIENCE`; inspect consented portfolio/work sample and observed adult-model practical. No platform family gate. Legal review required for privacy, audio/video/image rights, data retention, venue permission and child safeguarding.
- **Must not activate:** no audio/video consent protocol, no secure raw-file handling/deletion rule, unsafe equipment setup, unresolved venue/legal requirements, or critical failure.

## 6. Administrator-led verification process

This is a proposed workflow; current production code does not yet store the complete evidence set or support per-service approval. A future implementation must be designed, reviewed and tested separately. **Do not enter sample or fictional records in production.** Terms such as “approved safety contact”, “approved specialist”, “safe waste route” and “approved product list” name prerequisites, not verified operational services. Until an owner has named and tested a route, workers must stop at a safe distance, must not touch, collect or transport hazardous material, and must defer/report through a channel actually approved by the owner. No emergency, chemical, wastewater or hazardous-waste procedure is professionally certified by this AI-assisted draft.

1. **Enrolment:** authenticate the worker using the existing account and identity/KYC workflow; verify the worker identity through the already-approved process. Record the Firebase UID and a reference to the KYC decision, not a duplicate ID number or document image in the training record. Confirm that the person requests a specific service ID/name and understands that internal training is not a licence.
2. **Assignment:** assign Layer A, Layer B, and each requested Layer C service separately. Display the exact service name, ID, category/family, course version, exclusions, estimated attendance and any unresolved legal/credential blocker. Do not assign another service by family similarity.
3. **Attendance:** instructor checks in the correct worker UID at each session; records module/program version, service ID where relevant, local date/time, start/end, delivery mode/location, language/interpreter, instructor UID, attendance/absence and make-up session. Worker acknowledgement is recorded. Video completion or a local tick is not attendance evidence.
4. **Learning completion:** mark attendance only after instructor verifies participation, activity and teach-back. A missed session is made up using the same or approved equivalent content/version. Keep Layer A/B attendance separate from service module attendance.
5. **Written/oral assessment:** use a versioned item bank and answer key. Record assessment version, item IDs, response method/language/accommodation, score/max, critical item results and assessor. For oral assessment, assessor records the question and worker's answer as close to verbatim as practical, reads it back and obtains acknowledgement; do not coach the answer.
6. **Practical demonstration:** use the exact service rubric, approved training equipment and safe controlled setting. Record task brief, equipment/PPE, conditions, rubric points, observed actions, each critical checkpoint, any stop/fail event and assessor identity. No customer job may be used as an assessment unless separately authorized, insured and safely supervised under a later approved protocol.
7. **Administrator review:** a reviewer competent in that service verifies the worker binding, course version, attendance, assessment, critical-item results, practical evidence and evidence integrity for the internal course outcome. Record `EXPERIENCE` evidence and external qualification/licence/legal determinations as distinct dispositions with their separately authorized reviewers; they are not training scores and are not inferred from an internal pass. An assessor cannot recommend an outcome outside verified competence. Proposed: a second reviewer audits high-consequence exceptions, accommodations or disputed results.
8. **Decision:** the assessor records a proposed recommendation using `ASSESSMENT_PASS_PENDING_REVIEW`, `REASSESSMENT_REQUIRED`, or `INCOMPLETE_OR_HOLD`, with the reason and evidence references. After an independent authorized reviewer confirms the approved internal course evidence, the exact service may receive the proposed `INTERNAL_TRAINING_PASS` outcome for internal training only. That result does not verify the source `EXPERIENCE` signal, external credential/licence/legal status, per-service approval/eligibility or activation. Any applicable experience or external requirement remains a separately recorded gate; unresolved required gates hold the downstream service decision without being recoded as an internal training failure. The assessment-standard labels `NOT_ASSESSED`, `IN_PROGRESS` and `UNCONFIRMED` describe workflow/evidence states, not pass recommendations. Do not use `APPROVED`, `COMPLETED` or `CHANGES_REQUIRED` as proposed per-service training outcomes: those are existing platform review/global status terms, not this draft vocabulary. Current backend approval remains fail-closed.
9. **Retake/remediation:** give the worker the failed criterion, corrective lesson and accessible practice. Schedule a new assessment with a new attempt ID and preferably a different assessor after failure/appeal. Preserve earlier attempts; never overwrite a failed result. Apply the provisional limits in the assessment-standard draft only after owner approval.
10. **Final recording:** close the record only when every required A/B module and the service-specific C module pass and the independent reviewer signs the result. Store a service-specific training result separately from KYC/guarantor decision, legal credential record and global activation decision. Activation must still go through its own approved server workflow.

### Required administrator evidence fields

At minimum, the future controlled record must capture all requested items, plus traceability. Exact schema, access policy, retention and implementation require owner/security/legal approval.

| Evidence field | Required content |
|---|---|
| Worker identity | Firebase UID; verified identity status/reference and KYC decision reference; no duplicate NIN/photo unless a separately approved lawful purpose requires it. |
| Service | Exact `srv_...` ID, exact catalogue name, category and family; record one service per completion. |
| Programme | Programme version/approval state, module versions and checksum or immutable content reference; show draft version as draft until approved. |
| Attendance | Each training/assessment date, start/end/time zone, duration, location or delivery mode, instructor UID, language/interpreter, attendance/make-up and worker acknowledgement. |
| Assessment | Written/oral method, version, item IDs, score/max/percentage, response language/accommodation, answer record, assessor UID, date, critical questions each correct/incorrect and remediation. |
| Practical demonstration | Task/setup, date, venue, equipment/PPE, observed actions, criterion-level rubric, score/max, critical-failure flag/reason, assessor UID and competence authorization. |
| Experience / credential disposition | Existing catalogue `EXPERIENCE` signal preserved; owner-approved experience-evidence type, evidence reference, reviewer decision and rationale. If a legal/external credential is required, authority/type/reference, expiry/verification source and separate credential status; “not identified in repository” is not “not required”. |
| Review | Reviewer UID and role/competence, review date, conflict-of-interest declaration if adopted, evidence refs inspected, question/concern and status. |
| Final decision | Per-service decision/status, decision date, authorizing reviewer, detailed reason, record/version, scope/exclusions, retake number and appeal/correction reference. |
| Privacy and audit | Least-privilege storage reference, access history, consent/purpose where required, retention/deletion schedule after legal/privacy review; no public links or credentials. |

### Kampala pilot readiness questions (all 14 retained as design candidates; none approved)

All rows are training-design candidates only. “Draft designed” means this document proposes materials; it does **not** mean a reviewed/approved curriculum, assessor, lawful scope, customer control or evidence system exists. No service is approved for the March 2027 Kampala pilot or activation. Every service remains **NOT READY TO ACTIVATE** until its row’s service-specific conditions and the common A/B/identity/qualification/activation gates are separately satisfied by authorized owners.

| ID / service | Training material & assessment to approve | Practical method / administrator capability | External qualification/legal review | Service-specific safety & customer controls | Evidence/readiness blocker before activation |
|---|---|---|---|---|---|
| `srv_036` Deep Home & Move-In Cleaning | Approve product-label, contamination boundaries, room checklist and quiz key. | Mock-room demonstration; assessor calibrated on surface/product/segregation rubric. | Verify local chemical, waste, business/site requirements; `EXPERIENCE` evidence method is not defined in source. | Approved product list; no biohazard/mold/sharps or high-access tasks; access, pets, valuables, wet-floor and damage controls. | No approved course version, product control, assessor registry, work-sample/reference policy or trusted per-service record. |
| `srv_037` Routine Domestic House Cleaning | Approve room checklist, exclusions, privacy/property questions. | Routine room demonstration; assessor evaluates scope and safe sequence. | Legal review of household-work/product conditions; no family-key licence gate is not a legal clearance. | Authorized rooms, keys/access, valuables, children/pets, floor/cord protection and truthful handover. | Same common evidence/store blocker; service-specific experience verification method needed. |
| `srv_044` Hand Washing & Line Drying | Approve fabric/label, product and contamination lesson and answer key. | Controlled sorting/wash/rinse/dry task; instructor checks safe lifting/hygiene. | Verify product, water/discharge and any business requirements. | Care labels, colour transfer, clean/dirty separation, heavy loads and safe drying path. | No reviewed laundry course, water/product policy, experience evidence disposition or per-service record. |
| `srv_045` Ironing & Wardrobe Organization | Approve heat/electrical and garment-label module/quiz. | Safe equipment setup and mock-garment task; assessor competent in fabric/heat practice. | Confirm any local trade/sanitation/business requirements; no platform licence gate does not decide law. | Intact equipment, attended hot iron, clear cord, customer permission before organizing private items. | No equipment standard, calibrated assessor, recorded practical and per-service approval. |
| `srv_046` Shoe & Sneaker Deep Care Cleaning | Approve material recognition, spot test, product exclusions. | Material samples, adverse spot-test stop and controlled panel clean. | Confirm permitted products/solvents and disposal; no source legal finding. | Ventilation, labels, protect dye/adhesive, no unknown mold/solvents or unsupported restoration claims. | Approved product/material chart, evidence policy and controlled record not implemented. |
| `srv_050` Garden Bed Planting & Weed Control | Approve manual-only lesson, plant/utility stop rules and quiz. | Ground-level mock bed with named plants and simulated buried-service marker. | Check plant/waste, fertilizer, runoff and any future pesticide rules with relevant authority; chemical application excluded until reviewed. | Customer-approved bed map, children/pets, tools, unknown plants, heat, water and no digging near unknown services. | No locally validated plant/scope list, assessor calibration, experience evidence process or per-service system. |
| `srv_051` Compound Leaf Raking & Sweeping | Approve waste and sharps boundaries. | Mock compound survey/rake/bag and safe refusal drill. | Confirm local waste/fire/disposal requirements; no open burning in draft scope. | Keep exits/drains clear, no burning, traffic exposure or bare-hand sharp handling. | Waste route, practical assessor and per-service evidence record need owner approval. |
| `srv_102` Mobile Car Foam Wash & Vacuum | Approve wash chemistry, vehicle limits and runoff plan. | Stationary vehicle/mock panel, low-pressure wash, vacuum and pre/post checklist. | Confirm water-discharge, venue/parking and business conditions with local counsel/authority. | Owner retains keys; no driving/engine/roadside work; approved bay/runoff, damage, valuables and power/water separation. | No wash-bay/runoff standard, insurance/customer damage evidence protocol or credential/legal determination. |
| `srv_104` Car Interior Deep Shampoo & Leather Care | Approve material/product guide, wetness and airbag/restraint exclusions. | Mock cabin/material panels with extraction and electronics/restraint boundaries. | Confirm product, water-discharge and local service conditions. | No seat/restraint/airbag disassembly, no biohazard/mold, spot test, dry-out and customer-data protection. | No approved chemicals/equipment, specialist assessor list, experience/credential disposition or secure evidence record. |
| `srv_106` Men's Doorstep Haircut & Beard Trim | Approve hygiene, consent, tool/sharps, adult-first and referral content. | Mannequin-based clipper/scissor demonstration; assessor competent in safe sanitation. | Verify any local barbering/sanitation/business credentials with KCCA/competent authority/counsel; no legal conclusion. | Clean tools, single-use items, client consent, stop on skin symptoms, safe access/household boundaries. | Hygiene product/standard, assessor capability, scope of shaving/razor, credential verification and safe service evidence unresolved. |
| `srv_107` Women's Braiding, Dreadlocks & Weaving | Approve tension, product, allergy, pain and hygiene lesson. | Mannequin practical with tension checks and stop/refusal role-play. | Verify local cosmetology/sanitation/business conditions and any credential rules. | Product disclosure, no unapproved chemical/adhesive/heat, consent and immediate stop for pain/reaction. | No validated service boundary/assessor, portfolio/reference method, local requirement review or per-service record. |
| `srv_109` Bridal & Event Makeup Application | Approve hygiene, ingredient, reaction, event/photo and non-invasive scope. | Mannequin/adult volunteer only with consent, single-use applicator practical. | Verify any product/sanitation/business requirements locally; no legal finding. | In-date labelled products, non-sharing, consent, allergy stop/referral, no permanent/medical service. | Product list, assessor calibration, privacy/image policy and external requirements need sign-off. |
| `srv_122` Event Photography & Portrait Shoots | Approve consent, venue, data handling, image-rights and adults-only draft boundary. | Adult-model shot list, safe equipment setup, private transfer/deletion task. | Legal/privacy review for image rights, venue permissions, retention and any child-content pathway. | No covert capture, no unapproved minor, secure files, clear no-photo boundary, safe trip-free setup. | No approved consent/retention model, assessor, secure media evidence or legal sign-off. |
| `srv_123` Event Videography & Highlight Reel | Approve video **and audio** consent, no-film zones, data and rig safety. | Adult-model capture/audio, safe tripod/cable setup, restricted transfer/delete. | Legal/privacy review for audio/video/image rights, venue and child safeguarding. | No covert sound, no unapproved minors/drone/roof rig, safe egress and secure raw files. | No approved multi-party consent/retention model, assessor, secure evidence store or legal sign-off. |

## 7. Legal, professional and activation boundaries

- The source expresses `EXPERIENCE` for all 14, but the repository does not establish how the platform authenticates work experience. Owners must approve the evidence type and verification method; this draft proposes practical observation plus an appropriate sample/reference, not a current requirement.
- The current platform family licence gate does not include any of these P0 families. That is a code fact only. It is not evidence that external licensing, local business permissions, environmental conditions, hygiene requirements, venue permissions or privacy duties are absent.
- Ask a competent Ugandan legal adviser and relevant authority (for example the local authority/environmental/health authority appropriate to the exact activity) to decide whether any credential, permit or registration applies. Specific legal questions requiring review are listed per service in the readiness matrix and in §8. Do not name a qualification “required by law” or “not required” until a competent source confirms it.
- Keep these decisions separate: **identity/KYC; guarantor review; external qualification/licence review; Layer A completion; Layer B completion; per-service Layer C result; final worker activation.** One must not imply another. The programme must never issue a state or copy that represents internal training as a national certificate or licence.

## 8. Owner decisions and unresolved legal/safety questions

The programme is a draft, not an approved policy. Owners must explicitly decide and record:

1. Confirm that all 14 exact IDs remain in this training-design candidate pool; approve exact task boundaries/exclusions per service without renaming, merging or removing any catalogue service. Make any March 2027 pilot inclusion decision separately; this draft makes none.
2. Define the meaning and acceptable evidence for source `qualExpected = EXPERIENCE` for each worker/service pair; decide whether a sample/reference, prior work history, or another equivalent is required and how it is checked.
3. Have Ugandan legal/regulatory advisers and appropriate authorities review all 14 services for external licences, professional registration, permits, sanitation/product/waste/water/venue/privacy requirements. Confirm whether the existing family-level licence policy maps to the precise `srv_...` scope; do not assume “no gate” means “no law”.
4. Approve course duration, delivery mode/language, instructor qualification, curriculum update cadence and actual attendance standard. Reconcile the existing UI's 2–3-day wording with these draft contact-time estimates before making a duration claim.
5. Approve assessment thresholds, critical-failure questions, practical rubrics, retake/appeal limits and accessibility accommodations in `SKILLS_EXCHANGE_TRAINING_ASSESSMENT_STANDARD_DRAFT.md`.
6. Define assessor competence by service; approve calibration, conflict-of-interest controls, second-review cases and how competency is refreshed.
7. Approve the exact attendance/assessment/practical evidence store, access roles, data minimization, retention/deletion schedule and audit requirements. Do not store sensitive ID or customer media in a broad/admin-readable field by default.
8. Resolve the guarantor/KYC workflow linkage: verify that current operational KYC approval includes the existing guarantor requirements, or specify a separately enforced gate before activation. Do not infer it from the service-training result.
9. Decide whether worker activation is global or must be service-specific. If a single global activation allows quoting for a service without its service-specific pass or external credential, define and implement an explicit fail-closed per-service eligibility gate in a later, reviewed change.
10. Obtain safety-owner sign-off for emergency contacts, refusal/stop-work process, chemical/product list, waste/runoff handling, child/vulnerable-person safeguards, customer-property controls and incident thresholds before a live cohort.

## 9. A2-D completion checklist

| Requirement | Draft coverage | Still required before operational use |
|---|---|---|
| All 14 IDs/names/categories/families/qualification signals | Exact list in §1 and individual modules C1–C14; source/audit matched. | Confirm each remains a design candidate; no March 2027 pilot approval or technical per-service gate exists. |
| Layer A | Eight detailed modules with lesson content, Kampala examples, exercises, question keys and draft pass rules. | Content review, translation/accessibility review, instructor materials and owner approval. |
| Layer B | Ten detailed safety modules, critical questions, answer keys, stop-work rules and drills. | Safety-owner/legal review and assessor calibration; integrate a critical-item fail-closed mechanism later. |
| Layer C | Fourteen unique service modules, scope, refuse/refer boundaries, hazards, tools/PPE, practical demo, questions, critical failures, weighted rubric, qualification/evidence and activation conditions. | Technical expert review, service evidence source, local legal review and approved assessors. |
| Admin process/evidence | End-to-end process and exact evidence fields in §6. | No trusted programme/attendance/per-service record implementation currently exists; schema, security and retention must be separately approved. |
| Activation separation | Identity, guarantor, credentials, training, service eligibility and activation are explicitly separate. | Current application has a global training bit; implement/test any service-specific eligibility only in a later authorized task. |
| Legal status | No law/licence claims invented; uncertainty labelled. | Ugandan legal adviser and relevant authorities must confirm each potentially regulated activity and any credential/permit. |

**Conclusion:** this is a detailed design draft covering all 14 independent service candidates. It is not an approved curriculum, legal determination, operational gate, training completion record or approval for the March 2027 Kampala pilot. Keep the existing server approval path fail-closed; do not grant global training completion, per-service approval or activation. Any later course/evidence implementation and pilot decision requires separate owner approval, trusted evidence, security review and tested fail-closed controls, with identity, guarantors, experience, external credentials, training, service eligibility and activation kept distinct.
