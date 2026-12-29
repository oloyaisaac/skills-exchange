# Skills Exchange — Product Requirements Document (PRD)

## 1. Executive Summary & Product Model

### Product Purpose
Skills Exchange is a hyperlocal peer-to-peer services marketplace operating in East African urban centers (Uganda, Kenya, Tanzania, Rwanda). It connects nearby residents (clients) with verified local workers and service providers for home repairs, maintenance, technical tasks, personal services, and recurring contracts.

### Operational Surfaces
The current repository scope has two native Android experiences:
1. **Client Experience (Android App)**: Search nearby specialists, post jobs, receive and compare multiple quotes, hire workers, negotiate recurring contracts, fund Mobile Money escrow, verify doorstep arrivals, chat, and review workers.
2. **Worker Experience (Android App)**: Separate worker dashboard gated by identity verification and training activation. Allows workers to toggle availability, browse job requests, submit quotes, request material advances, submit ground proof photos, and receive Mobile Money payouts.

Administrative capabilities are a requested product area, not a third native Android surface. The user selected a separate web dashboard as the product/platform direction (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed); the current Android app remains customer/worker-only with no native operator destinations. This direction is not an approved technical architecture, access model, or implementation authorization. Server callables remain capability-gated and audited. See §10 and §14 Q10 for the remaining approval gates.

### Unified Account Model
A user creates a single account during registration and selects an initial mode (`Client` or `Worker`).
- A single person owns **one account**.
- A user registered as a Client can apply at any time to become a Worker.
- A user registered as a Worker can seamlessly switch to Client mode to hire other specialists.
- Two separate accounts are never created for the same individual.
- Worker functionality remains strictly gated behind verification approval and admin activation.

---

## 2. Product Goals

### MVP Goals (v1.0 Production Readiness)
1. **Unified Account & Role Switching**: Support single user profile with client/worker mode toggling and verification gating.
2. **Client GPS Onboarding**: Acquire location coordinates with manual neighborhood correction option (no National ID required for clients).
3. **Mandatory Worker Verification Pipeline**: Collect Uganda National ID (front & back), full legal name, DOB, gender, and exactly **two guarantors** with complete ID documents.
4. **Service Taxonomy (125 Services)**: Enforce a structured 125-service catalog categorized into 5 main hubs with related skill validation (1 Primary + up to 2 Related Additional Skills).
5. **Flexible Qualification Evidence**: Support formal certificates or alternative admin-approved evidence (demonstration video, work photos, in-person visit).
6. **Verification Lifecycle & 48-Hour SLA**: Enforce state transitions (`Application In Progress` -> `Submitted` -> `Under Review` -> `Changes Required`/`Rejected`/`Approved`), tracking timestamps to target 48-hour review decisions.
7. **Worker Training & Admin Activation Gate**: Track 2-3 day training completion before admin activates worker eligibility to bid.
8. **Secure Document Storage & Privacy**: Isolate National IDs, guarantor IDs, and certificates in secure Firebase Storage accessible only by admins. Obfuscate exact client addresses on public worker profiles (district-level job distribution stats only).
9. **Dual Marketplace Discovery**: Support both direct nearby worker selection and open job multi-quote bidding.
10. **One-Time & Recurring Contracts**: Support single jobs and recurring contract schedules (Daily, Weekly, Bi-weekly, Monthly, Custom) with negotiated pricing.
11. **Escrow Payments & Doorstep Security**: Mobile Money (MTN MoMo / Airtel Money) escrow lock, dynamic 4-digit doorstep PIN generation, and emergency SOS alerts.
12. **Administrative Operations Architecture (DEFERRED; web platform selected, technical gates pending)**: The user selected a separate web dashboard (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed). Approve the technical specification/access model and named operator authorization before implementation; this selection does not approve a framework, domain, hosting model, or deployment.

---

## 3. Account Model & User Roles

### Registration & Role Flow
```text
                       ┌─────────────────────────┐
                       │   Initial Registration  │
                       └────────────┬────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    ▼                               ▼
          ┌───────────────────┐           ┌───────────────────┐
          │   Client Mode     │           │   Worker Mode     │
          │ (Immediate Access)│           │ (Requires KYC)    │
          └─────────┬─────────┘           └─────────┬─────────┘
                    │                               │
                    │ Apply to become Worker        │ Immediate Client
                    ▼                               │ Access Included
          ┌───────────────────┐                     │
          │ Worker KYC Submit │<────────────────────┘
          └─────────┬─────────┘
                    │
                    ▼
          ┌───────────────────┐
          │   Under Review    │ (48h Operational SLA Target)
          └─────────┬─────────┘
                    │ Approved
                    ▼
          ┌───────────────────┐
          │  Training (2-3d)  │ (Covers platform rules)
          └─────────┬─────────┘
                    │ Completed & Admin Activated
                    ▼
          ┌───────────────────┐
          │ Active Worker Mode│
          └───────────────────┘
```

### Permission Matrix

| Operation / Feature | Client Mode | Unverified Worker | Active Worker | Authorized Operator (web selected; access pending) | Guest |
|---|---|---|---|---|---|
| Browse nearby workers | ✅ | ✅ | ✅ | ✅ | ✅ |
| Search 125-service catalog | ✅ | ✅ | ✅ | ✅ | ✅ |
| Post one-time / recurring job | ✅ | ✅ | ✅ | ❌ | ❌ |
| Fund Mobile Money Escrow | ✅ | ✅ | ✅ | ❌ | ❌ |
| Submit worker application | N/A | ✅ | ✅ | ❌ | ❌ |
| Upload National ID & 2 Guarantors | N/A | ✅ | ✅ | ❌ | ❌ |
| Submit quote on open job | ❌ | ❌ (Gated) | ✅ | ❌ | ❌ |
| Access Worker Dashboard | ❌ | ❌ (Gated) | ✅ | ❌ | ❌ |
| Receive MoMo Escrow Payouts | ❌ | ❌ | ✅ | ❌ | ❌ |
| Review KYC Docs & Guarantor IDs | ❌ | ❌ | ❌ | ✅ (Strict) | ❌ |
| Approve / Reject / Request Changes | ❌ | ❌ | ❌ | ✅ | ❌ |
| Activate / Deactivate Worker | ❌ | ❌ | ❌ | ✅ | ❌ |

---

## 4. Client Onboarding & Location Management

### Information Collected
- Full Legal Name
- Verified Mobile Phone Number (SMS OTP)
- Optional Profile Photo
- Current District (e.g. Kampala, Wakiso, Mukono)
- Current Location Address / Landmark
- Device GPS Coordinates (Latitude / Longitude) when permission granted
- Manual Location Correction: Client can drag map pin or select neighborhood if GPS/geocoding is inaccurate.

### Privacy & Identity Policy
- Client National ID verification is **NOT required**.
- Client exact street coordinates are never displayed publicly.

---

## 5. Worker Verification & KYC Engine

### 5.1 Mandatory Application Data
- **Identity**: Full legal name as shown on National ID, National ID Number, Phone Number, Date of Birth, Gender.
- **Primary Identification**: Uganda National ID (Front & Back photos). *Note: Uganda National ID is default/primary. Without an eligible accepted ID, worker cannot qualify for activation.*
- **Location**: District, Address, GPS coordinates, Human-readable location. (Editable later).
- **Professional Details**: Primary Skill, up to 2 Related Additional Skills, Years of Experience, Bio/Description, Profile Photo.

### 5.2 Mandatory Two-Guarantor Requirement
Every worker application **MUST** include exactly **two distinct guarantors**. One guarantor cannot substitute for two.

For EACH Guarantor:
- Full Name
- Phone Number
- Relationship to Worker (e.g., Former Employer, Community Leader, Relative)
- District / Location
- Guarantor National ID Front photo
- Guarantor National ID Back photo

Guarantor data models and verification statuses are stored separately from worker identity fields.

### 5.3 Primary Skill Qualification & Alternative Evidence
- **Primary Skill**: Requires qualification evidence.
- **Formal Evidence**: Certificate / Diploma from a recognized institute or trade school.
- **Alternative Evidence (Informal Trade Workers)**: Demonstration video, portfolio photo evidence, in-person trade evaluation visit, or admin-approved trade reference.
- **Additional Skills**: Do not require formal certificate uploads if related to primary skill.

### 5.4 Verification Lifecycle State Machine
```text
NOT_STARTED -> APPLICATION_IN_PROGRESS -> SUBMITTED -> UNDER_REVIEW
                                                            │
                     ┌──────────────────────────────────────┴──────────────────────────────────────┐
                     ▼                                                                             ▼
             CHANGES_REQUIRED                                                                  APPROVED
                     │                                                                             │
                     ▼ (Worker updates docs & resubmits)                                           ▼
                RESUBMITTED ───> UNDER_REVIEW                                               TRAINING_PENDING
                                                                                                   │
                                                                                                   ▼ (2-3 Days Completed)
                                                                                            TRAINING_COMPLETED
                                                                                                   │
                                                                                                   ▼ (Admin Toggles Activation)
                                                                                                ACTIVATED
```

- **48-Hour SLA Target**: `submittedAt` and `reviewedAt` timestamps are recorded. System tracks review turnaround against the 48-hour operational target.
- **Changes Required Screen**: If admin flags blurry IDs or invalid certificates, worker is presented with a restricted screen displaying the admin's feedback reason and an "Update Documents" button. Normal worker dashboard access remains blocked.
- **Customer Support Contact**: Direct Phone and WhatsApp customer support links displayed on verification screens.

---

## 6. Worker Training & Activation Gating

- **Sequence**: `Approved` -> `Training` -> `Activated`.
- **Training Duration**: 2 to 3 days covering platform quality standards, customer etiquette, safety protocols, and escrow rules.
- **Delivery Formats**: Video modules, WhatsApp training groups, online reference materials.
- **Completion Tracking**: Progress status (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) tracked per worker.
- **Activation Gate**: Worker cannot receive job broadcasts, appear in nearby searches, or submit quotes until Admin verifies `KYC Approved` + `Training Completed` and explicitly toggles `isActivated = true`.

---

## 7. Service Taxonomy & 125-Service Catalog

Workers select **1 Primary Skill** + up to **2 Related Additional Skills**. Additional skills must belong to the same logical service family as the primary skill.

The platform enforces a structured **125-Service Taxonomy** divided into 5 core category hubs:

### Category 1: Construction & Building (30 Services)
| Service ID | Service Name | Skill Family | Qual. Evidence Expected | Primary Eligible | Additional Eligible |
|---|---|---|---|---|---|
| `CONST-01` | Domestic Plumbing & Pipe Leak Repair | Plumbing & Fluid Systems | Yes | Yes | Yes |
| `CONST-02` | Commercial Pipefitting & Drainage | Plumbing & Fluid Systems | Yes | Yes | Yes |
| `CONST-03` | Water Tank & Pump Installation | Plumbing & Fluid Systems | Yes | Yes | Yes |
| `CONST-04` | Sanitary Fixture & Septic Maintenance | Plumbing & Fluid Systems | No | Yes | Yes |
| `CONST-05` | Residential Electrical Wiring | Electrical & Power | Yes | Yes | Yes |
| `CONST-06` | Industrial Panel & Breaker Upgrades | Electrical & Power | Yes | Yes | Yes |
| `CONST-07` | Backup Generator Installation & Repair | Electrical & Power | Yes | Yes | Yes |
| `CONST-08` | Lighting Fixture & Fan Fitting | Electrical & Power | No | Yes | Yes |
| `CONST-09` | Rough Carpentry & Wood Framing | Carpentry & Joinery | No | Yes | Yes |
| `CONST-10` | Custom Cabinetry & Furniture Making | Carpentry & Joinery | No | Yes | Yes |
| `CONST-11` | Hardwood & Laminate Flooring | Carpentry & Joinery | No | Yes | Yes |
| `CONST-12` | Roof Truss & Timber Repair | Carpentry & Joinery | No | Yes | Yes |
| `CONST-13` | Masonry & Bricklaying | Masonry & Concrete | No | Yes | Yes |
| `CONST-14` | Concrete Foundation & Slab Pouring | Masonry & Concrete | Yes | Yes | Yes |
| `CONST-15` | Plastering & Rendering | Masonry & Concrete | No | Yes | Yes |
| `CONST-16` | Stone Paver & Driveway Laying | Masonry & Concrete | No | Yes | Yes |
| `CONST-17` | Interior & Exterior House Painting | Finishing & Decoration | No | Yes | Yes |
| `CONST-18` | Spray Painting & Wood Staining | Finishing & Decoration | No | Yes | Yes |
| `CONST-19` | Wall Tiling & Backsplash Fitting | Finishing & Decoration | No | Yes | Yes |
| `CONST-20` | POP & Gypsum Ceiling Installation | Finishing & Decoration | No | Yes | Yes |
| `CONST-21` | Structural Steel Welding | Metal Fabrication | Yes | Yes | Yes |
| `CONST-22` | Security Gate & Metal Railing Welding | Metal Fabrication | No | Yes | Yes |
| `CONST-23` | Iron Sheet Roofing & Gutters | Roofing & Weatherproofing | No | Yes | Yes |
| `CONST-24` | Waterproofing & Leak Proofing | Roofing & Weatherproofing | No | Yes | Yes |
| `CONST-25` | Glass Window & Door Fitting | Glass & Aluminum | No | Yes | Yes |
| `CONST-26` | Aluminum Partitioning & Shopfronts | Glass & Aluminum | No | Yes | Yes |
| `CONST-27` | Scaffolding Rigging & Erection | Site Logistics | Yes | Yes | Yes |
| `CONST-28` | Demolition & Debris Clearance | Site Logistics | No | Yes | Yes |
| `CONST-29` | Borehole & Water Well Repair | Heavy Trades | Yes | Yes | Yes |
| `CONST-30` | Fencing & Perimeter Wall Construction | Security Infrastructure | No | Yes | Yes |

### Category 2: Cleaning & Home Services (25 Services)
| Service ID | Service Name | Skill Family | Qual. Evidence Expected | Primary Eligible | Additional Eligible |
|---|---|---|---|---|---|
| `CLEAN-01` | Deep House Cleaning & Sanitation | Residential Cleaning | No | Yes | Yes |
| `CLEAN-02` | Post-Renovation Site Cleanup | Residential Cleaning | No | Yes | Yes |
| `CLEAN-03` | Move-In / Move-Out Deep Clean | Residential Cleaning | No | Yes | Yes |
| `CLEAN-04` | Office & Commercial Janitorial Clean | Commercial Cleaning | No | Yes | Yes |
| `CLEAN-05` | Carpet & Upholstery Steam Washing | Specialty Cleaning | No | Yes | Yes |
| `CLEAN-06` | Window Washing & Exterior Facade | Specialty Cleaning | No | Yes | Yes |
| `CLEAN-07` | Compound & Lawn Grass Mowing | Grounds & Gardening | No | Yes | Yes |
| `CLEAN-08` | Tree Trimming & Hedge Pruning | Grounds & Gardening | No | Yes | Yes |
| `CLEAN-09` | Landscape Design & Flower Bed Care | Grounds & Gardening | No | Yes | Yes |
| `CLEAN-10` | Agricultural Garden Weeding & Tilling | Grounds & Gardening | No | Yes | Yes |
| `CLEAN-11` | Residential Laundry & Ironing | Domestic Services | No | Yes | Yes |
| `CLEAN-12` | Fumigation & Vector Pest Control | Environmental Health | Yes | Yes | Yes |
| `CLEAN-13` | House Moving & Relocation Loading | Moving Logistics | No | Yes | Yes |
| `CLEAN-14` | Heavy Furniture Assembly & Rigging | Moving Logistics | No | Yes | Yes |
| `CLEAN-15` | Garbage & Waste Hauling | Waste Management | No | Yes | Yes |
| `CLEAN-16` | Pool Cleaning & Chemical Treatment | Aquatic Care | Yes | Yes | Yes |
| `CLEAN-17` | Septic Tank Pumping & Exhausting | Environmental Health | Yes | Yes | Yes |
| `CLEAN-18` | Curtain & Blind Installation | Interior Setup | No | Yes | Yes |
| `CLEAN-19` | Home Organization & Decluttering | Domestic Services | No | Yes | Yes |
| `CLEAN-20` | Pressure Washing Driveways & Patio | Specialty Cleaning | No | Yes | Yes |
| `CLEAN-21` | Water Tank Cleaning & Chlorination | Sanitation | No | Yes | Yes |
| `CLEAN-22` | Solar Panel Surface Cleaning | Maintenance | No | Yes | Yes |
| `CLEAN-23` | Shoe Repair & Cobbling | Leathercraft | No | Yes | Yes |
| `CLEAN-24` | Mattress Sanitization & Stain Extraction | Specialty Cleaning | No | Yes | Yes |
| `CLEAN-25` | Commercial Kitchen Grease Trap Clean | Commercial Cleaning | Yes | Yes | Yes |

### Category 3: Technology & Electronics (25 Services)
| Service ID | Service Name | Skill Family | Qual. Evidence Expected | Primary Eligible | Additional Eligible |
|---|---|---|---|---|---|
| `TECH-01` | Smartphone Hardware Screen & Battery Fix | Mobile Repair | No | Yes | Yes |
| `TECH-02` | Mobile Motherboard Soldering & Micro-repair | Mobile Repair | Yes | Yes | Yes |
| `TECH-03` | Laptop Hardware Repair & Upgrades | Computer Hardware | Yes | Yes | Yes |
| `TECH-04` | PC Desktop Building & Diagnostics | Computer Hardware | No | Yes | Yes |
| `TECH-05` | CCTV Camera Wiring & DVR Config | Security Tech | Yes | Yes | Yes |
| `TECH-06` | Biometric Access Control & Smart Locks | Security Tech | Yes | Yes | Yes |
| `TECH-07` | Solar PV System Sizing & Inverter Install | Solar & Renewable | Yes | Yes | Yes |
| `TECH-08` | Solar Water Heater Setup & Service | Solar & Renewable | Yes | Yes | Yes |
| `TECH-09` | Refrigerator & Freezer Compressor Fix | Appliance Repair | Yes | Yes | Yes |
| `TECH-10` | Washing Machine & Dryer Service | Appliance Repair | Yes | Yes | Yes |
| `TECH-11` | Microwave & Kitchen Oven Repair | Appliance Repair | No | Yes | Yes |
| `TECH-12` | TV & Home Theater Decoder Setup | Consumer Electronics | No | Yes | Yes |
| `TECH-13` | Air Conditioning (AC) Sizing & Gas Refill | HVAC & Cooling | Yes | Yes | Yes |
| `TECH-14` | Office Wi-Fi Router & Mesh Networking | Networking | Yes | Yes | Yes |
| `TECH-15` | Fiber Optic Cable Splicing & Trunking | Networking | Yes | Yes | Yes |
| `TECH-16` | POS Machine & Receipt Printer Config | Commercial Hardware | Yes | Yes | Yes |
| `TECH-17` | Audio System & Speaker Installation | Consumer Electronics | No | Yes | Yes |
| `TECH-18` | Inverter & Battery Bank Wiring | Electrical Power | Yes | Yes | Yes |
| `TECH-19` | WordPress & Local Website Design | Digital Services | No | Yes | Yes |
| `TECH-20` | Graphic Design & Logo Branding | Digital Services | No | Yes | Yes |
| `TECH-21` | Software OS Installation & Virus Removal | Computer Software | No | Yes | Yes |
| `TECH-22` | Printer & Copier Maintenance | Office Tech | Yes | Yes | Yes |
| `TECH-23` | Intercom & PABX Phone System Setup | Networking | Yes | Yes | Yes |
| `TECH-24` | Vehicle GPS Tracker Installation | Telematics | Yes | Yes | Yes |
| `TECH-25` | Smart Home Automation Hub Config | Security Tech | Yes | Yes | Yes |

### Category 4: Automotive Services (20 Services)
| Service ID | Service Name | Skill Family | Qual. Evidence Expected | Primary Eligible | Additional Eligible |
|---|---|---|---|---|---|
| `AUTO-01` | General Car Engine Mechanical Service | Auto Mechanics | Yes | Yes | Yes |
| `AUTO-02` | Mobile Driveway Oil & Filter Change | Auto Mechanics | No | Yes | Yes |
| `AUTO-03` | Brake Pad Replacement & Rotor Polish | Auto Mechanics | No | Yes | Yes |
| `AUTO-04` | Auto Electrical Rewiring & Alternator Fix | Auto Electronics | Yes | Yes | Yes |
| `AUTO-05` | Car Battery Jumpstart & Replacement | Auto Electronics | No | Yes | Yes |
| `AUTO-06` | Motorcycle (Boda Boda) Engine Overhaul | Motorcycle Repair | No | Yes | Yes |
| `AUTO-07` | Motorcycle Tire Patching & Wheel Alignment | Motorcycle Repair | No | Yes | Yes |
| `AUTO-08` | Car AC Gas Refill & Leak Fix | HVAC Auto | Yes | Yes | Yes |
| `AUTO-09` | Auto Body Panel Beating & Dent Fix | Bodywork | No | Yes | Yes |
| `AUTO-10` | Car Spray Painting & Scratch Touch-up | Bodywork | No | Yes | Yes |
| `AUTO-11` | Mobile Car Detailing & Interior Wash | Car Wash | No | Yes | Yes |
| `AUTO-12` | Tire Mounting, Balancing & Vulcanizing | Tire Services | No | Yes | Yes |
| `AUTO-13` | OBD-II Computer Diagnostics Scan | Auto Electronics | Yes | Yes | Yes |
| `AUTO-14` | Suspension Bushing & Shock Replacement | Auto Mechanics | Yes | Yes | Yes |
| `AUTO-15` | Car Key Programming & Locksmithing | Locksmithing | Yes | Yes | Yes |
| `AUTO-16` | Clutch & Transmission Service | Auto Mechanics | Yes | Yes | Yes |
| `AUTO-17` | Windshield Glass Replacement | Auto Glass | No | Yes | Yes |
| `AUTO-18` | Car Audio & Alarm System Fitting | Auto Electronics | No | Yes | Yes |
| `AUTO-19` | Radiator & Engine Cooling System Fix | Auto Mechanics | No | Yes | Yes |
| `AUTO-20` | Tow Truck & Emergency Breakdown Assist | Breakdown Services | Yes | Yes | Yes |

### Category 5: Personal, Creative & Educational (25 Services)
| Service ID | Service Name | Skill Family | Qual. Evidence Expected | Primary Eligible | Additional Eligible |
|---|---|---|---|---|---|
| `PERS-01` | Mobile Men's Hair Barbering | Beauty & Grooming | No | Yes | Yes |
| `PERS-02` | Women's Hair Braiding & Styling | Beauty & Grooming | No | Yes | Yes |
| `PERS-03` | Bridal Makeup & Cosmetology | Beauty & Grooming | No | Yes | Yes |
| `PERS-04` | Manicure & Pedicure Nail Care | Beauty & Grooming | No | Yes | Yes |
| `PERS-05` | Bespoke Clothing Tailoring & Alteration | Fashion & Textiles | No | Yes | Yes |
| `PERS-06` | Primary School Math & Science Tutoring | Academic Tutoring | Yes | Yes | Yes |
| `PERS-07` | High School Physics & Chemistry Prep | Academic Tutoring | Yes | Yes | Yes |
| `PERS-08` | English & Swahili Language Instruction | Languages | Yes | Yes | Yes |
| `PERS-09` | Music Instrument Tutoring (Guitar/Piano) | Arts & Music | No | Yes | Yes |
| `PERS-10` | Event Portrait & Outdoor Photography | Media Production | No | Yes | Yes |
| `PERS-11` | Video Editing & Event Coverage | Media Production | No | Yes | Yes |
| `PERS-12` | Event Sound Equipment & DJ Setup | Event Services | No | Yes | Yes |
| `PERS-13` | Party Catering & Private Chef Services | Culinary | Yes | Yes | Yes |
| `PERS-14` | Event Decoration & Flower Arrangement | Event Services | No | Yes | Yes |
| `PERS-15` | Document Translation (Swahili/French/Luganda) | Languages | Yes | Yes | Yes |
| `PERS-16` | Home Fitness Training & Aerobics | Wellness | Yes | Yes | Yes |
| `PERS-17` | Massage & Physiotherapy Wellness | Wellness | Yes | Yes | Yes |
| `PERS-18` | Dog Training & Pet Grooming | Pet Care | No | Yes | Yes |
| `PERS-19` | Veterinary Vaccination & Pet Health | Animal Care | Yes | Yes | Yes |
| `PERS-20` | Commercial Signboard & Poster Printing | Print & Graphic | No | Yes | Yes |
| `PERS-21` | Cake Baking & Pastry Decoration | Culinary | No | Yes | Yes |
| `PERS-22` | Driver Instruction & Driving Lessons | Education | Yes | Yes | Yes |
| `PERS-23` | Childcare & Nanny Babysitting | Domestic Services | No | Yes | Yes |
| `PERS-24` | Elderly Caregiving & Assistance | Wellness | Yes | Yes | Yes |
| `PERS-25` | Legal Document Preparation Assistant | Professional Services | Yes | Yes | Yes |

---

## 8. Document Storage & Public Location Privacy

### 8.1 Firebase Storage Architecture
- All sensitive verification documents (National ID Front/Back, Guarantor ID Front/Back, Skill Certificates, Demo Videos) are stored in isolated Firebase Storage buckets under `gs://skills-exchange-private-docs/`.
- Strict Firebase Storage security rules enforce that document objects can ONLY be read or written by authorized Admin UIDs or the document owner during submission.
- Clients are NEVER granted read access to raw verification document URLs or National ID numbers.

### 8.2 Public Profile Privacy & Location Obfuscation
Client-facing worker profiles display public trust indicators without leaking sensitive PII or exact addresses:

```text
┌─────────────────────────────────────────────────────────┐
│  John Kateregga  ✓ VERIFIED WORKER                     │
│  ★ 4.8 (38 reviews) • Electrician                        │
│  Kampala District • 6 Years Experience                   │
│                                                         │
│  Primary Skill: Residential Electrical Wiring           │
│  Additional: Solar PV Setup, CCTV Wiring               │
│                                                         │
│  District Job History:                                  │
│  • Kampala Central: 42 Jobs Completed                   │
│  • Wakiso District: 18 Jobs Completed                   │
│  • Mukono District: 7 Jobs Completed                    │
└─────────────────────────────────────────────────────────┘
```
- **Reviews**: Public worker reviews hide reviewer names/identities to preserve client privacy.
- **Location**: Exact coordinates of past jobs are never exposed; only aggregated district-level statistics are shown.

---

## 9. Marketplace Discovery & Job Types

### 9.1 Discovery Modes
1. **Nearby Specialist Discovery**: Clients filter nearby verified workers by skill category, distance radius, rating, and hourly rate. Clients can directly contact or request a quote from a chosen worker.
2. **Open Job Marketplace**: Clients post a job request (title, description, budget, urgency, labor vs material breakdown). Relevant verified workers in the radius receive notifications and submit quotes. The client compares quotes and selects a worker.

### 9.2 Job Types & Recurring Contracts
- **One-Time Jobs (Default)**: Single-execution micro-jobs (e.g. leak repair, single tutoring session).
- **Recurring Contracts**: Ongoing service arrangements (e.g. weekly compound cleaning, bi-weekly catering, monthly AC maintenance).
- **Recurring Schedules**:
  - `DAILY`
  - `WEEKLY`
  - `BI_WEEKLY`
  - `MONTHLY`
  - `CUSTOM_DAYS` (e.g. Every Monday & Thursday)
- **Pricing & Negotiation**: Initial contract pricing is negotiated between client and worker via in-app quote proposals before escrow funding.

---

## 10. Administrative Web Dashboard Specification

**Status and scope:** The user selected a separate web dashboard as the product/platform direction (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed). This section remains a requested functional target, not an approved technical architecture/access model or evidence of a complete, approved, or deployed portal. A limited read-only dashboard prototype and queue callables now exist on this branch for engineering review; they do not satisfy ADMIN-001 or authorize operational use. Android remains customer/worker-only and native operator destinations remain removed. PRD `ADMIN-001` remains `UNVERIFIED`; related operator-console audits remain `BLOCKED`; `REM-132` remains `IN_PROGRESS`. The limited read-only prototype is not an approved operational dashboard. Do not expand it into an operational surface, deploy it, or provision operators until the technical specification/access model is approved and named operator authorization is recorded. No approved operational dashboard or deployed operator surface is established in this repository.

A dedicated separate web operational portal is the selected product/platform direction, and the user requested a Vercel-generated URL. A filtered search found no existing Skills Exchange project; the unconnected `skills-exchange-operator-preview` project now exists with static notice-preview build settings. It has no source connection, deployment, alias, or URL. Vercel reports the notice-only file deployment is missing the required `projectSettings` object; the connector accepts `project_settings` only as a string or null, and rejects an object before sending it. No page is live. The approved notice-only preview does not satisfy or relax the operational dashboard gates. The limited read-only prototype in `admin-dashboard/` is a local engineering artifact, not an approved or deployed operator portal; its narrow queue surface does not implement the requested review, activation, dispute-resolution, or support-management workflows. The existing `admin.skillsexchange.app` reference is a requested name only; custom domain, framework, and access-protection design remain unapproved:

```text
Admin Web Dashboard
  ├── Verification Queue Module
  │     ├── List pending worker applications sorted by submission timestamp (48h SLA timer)
  │     ├── Inspect worker Uganda National ID images (Front & Back)
  │     ├── Inspect 2 Guarantor records & Guarantor ID images
  │     ├── Inspect Primary Skill Certificate / Demo Video evidence
  │     └── Trigger Decisions: [Approve], [Reject (Reason)], [Request Changes (Reason)]
  │
  ├── Training & Activation Module
  │     ├── Track 2-3 day worker rule training progress
  │     └── Action: [Activate Worker] (Gates bidding eligibility) / [Deactivate / Suspend]
  │
  ├── Dispute Resolution Module
  │     ├── Inspect job chat logs, before/after photos, and escrow transaction trail
  │     └── Action: [Release Escrow to Worker] / [Refund to Client] / [Split Payout]
  │
  └── Support & Oversight Module
        ├── View transaction ledgers, SMS dispatch logs, and platform health telemetry
        └── Direct WhatsApp / Call support integration
```

---

## 11. Known Defect & Requirement Gap Inventory

### Critical Priority (P0)
- **SEC-01 (CONFIRMED)**: Firestore rules allow public read/write access to `/providers/{providerId}` without user ownership verification (`firestore.rules` line 34-36).
- **SEC-02 (CONFIRMED)**: Serverless webhook `processMoMoWebhook` (`functions/src/index.ts` line 63) lacks HMAC signature verification.
- **SEC-03 (NEW REQUIREMENT)**: Firebase Storage security rules missing for private KYC document buckets.
- **TEST-01 (CONFIRMED)**: Automated test suite fails build execution due to `ExampleRobolectricTest` string assertion mismatch ("My Application" vs "Skills Exchange") and `GreetingScreenshotTest` missing class references.
- **AI-01 (CONFIRMED)**: Gemini API calls specify non-existent model name `gemini-3.5-flash` in `GeminiAudioTranscriptionService.kt` and `GeminiMapsGroundingService.kt`.

### High Priority (P1)
- **ROLE-01 (NEW REQUIREMENT)**: Account role model missing unified Client/Worker schema with mode switching and verification gating.
- **KYC-01 (NEW REQUIREMENT)**: Missing 2-guarantor data model and National ID photo upload pipeline.
- **KYC-02 (NEW REQUIREMENT)**: Missing verification state machine (`UNDER_REVIEW`, `CHANGES_REQUIRED`, `APPROVED`) and 48h SLA tracking timestamps.
- **TRAIN-01 (NEW REQUIREMENT)**: Missing 2-3 day training tracking and admin activation gate.
- **ADMIN-01 (SEPARATE WEB PLATFORM SELECTED; SPEC/ACCESS PENDING)**: The user selected a separate web operator surface (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed). The technical architecture and access model are not approved; obtain approved specification/access and named operator authorization before operational implementation.
- **SKILL-01 (NEW REQUIREMENT)**: 125-service taxonomy data catalog and related-skill validation logic missing.
- **AUTH-01 (CONFIRMED)**: Phone authentication and Google Sign-In are simulated with local state flags.
- **PAY-01 (CONFIRMED)**: Mobile Money collection relies on coroutine `delay()` calls instead of live gateway API.
- **MAP-01 (CONFIRMED)**: Map view in `InteractiveMapView.kt` uses custom Canvas drawing instead of Google Maps SDK.

---

## 12. Implementation Phases Overview

The project backlog is organized into **15 Logical Implementation Phases**:
1. Phase 1: Baseline, Infrastructure & Test Stabilization
2. Phase 2: Security, Document Storage & Database Rule Hardening
3. Phase 3: Unified Account Architecture, Roles & Mode Switching
4. Phase 4: Service Taxonomy & Skill Catalog System (125 Services)
5. Phase 5: Client Onboarding & Location Management
6. Phase 6: Worker KYC Verification & Guarantor Engine (2 Guarantors + Document Upload)
7. Phase 7: Verification Lifecycle, Changes-Required & 48h SLA Tracking
8. Phase 8: Worker Training Tracking & Activation Gating
9. Phase 9: Administrative Operations Surface & Verification Queue (DEFERRED; web platform selected, spec/access pending)
10. Phase 10: Core Marketplace, Quotes & Job Types (One-Time & Recurring)
11. Phase 11: Mobile Money Payments & Escrow Engine
12. Phase 12: Location Privacy, Google Maps & AI Services
13. Phase 13: Communication, Safety & Doorstep Safeguards
14. Phase 14: Offline Synchronization & Reliability
15. Phase 15: Production QA & Release Readiness

---

## 13. Future Requirements & Post-Launch Enhancements

**Status: FUTURE / PLANNED / NOT IMPLEMENTED**

The requirements in this section were previously documented for future implementation. Section 13.1
(PAY-005) is now **implemented** — see the note at its head — but is not claimed production-ready until the
Android client sources its price from the server and a real payment lifecycle has been exercised
(`VERIFICATION_PENDING`). Section 13.2 remains future work.

---

### 13.1 Job Payment Fees / Platform Deductions (PAY-005)

**IMPLEMENTED (D-2026-11-24-48, owner-approved).** The model is WORKER-ONLY: the customer is charged no
platform fee of any kind, and both charges are deducted from the worker's labour earnings.

For every successfully completed job:

- **Worker-side commission**: 5% of the agreed LABOUR amount (500 bps)
- **App/platform maintenance fee**: 5% of the agreed LABOUR amount (500 bps)
- **Total platform deductions**: 10% of LABOUR when both are charged from the same transaction
- **Customer platform fee**: 0%. The customer pays labour + materials and nothing more.
- **Fee base**: labour only. Materials, parts, equipment, transport and reimbursable expenses are excluded.

The two 5% charges remain conceptually distinct in the requirements, the database (`commissionUgx` and
`maintenanceUgx` on every ledger entry), the ledger, reports and a future administrative reporting surface (platform not selected). Rounding is
half-up on the combined 10%, once, with the odd shilling to maintenance (`D-2026-11-19-3`, preserved).

The two 5% charges must remain conceptually distinct in the requirements and future UI/business logic.

The eventual implementation must clearly show:
- Job/payment amount
- 5% commission
- 5% app/platform fee
- Total deductions
- Resulting amount received by the relevant party

**Open Questions:**
- How exactly will the 5% commission and 5% app fee be calculated/charged in edge cases such as refunds, cancellations, partial payments, or disputes?

---

### 13.2 First-Time Worker Registration Fee (REG-001)

A first-time worker registration requires:

- **UGX 20,000 registration fee.**

The worker registration UI must clearly communicate that the applicant should prepare/pay UGX 20,000 for registration.

**IMPORTANT:** The exact internal breakdown/purpose of the UGX 20,000 has NOT yet been specified. Do not invent a breakdown.

**Open Questions:**
- What exactly does the UGX 20,000 worker registration fee cover?
- What exact payment mechanism will be used for the UGX 20,000 registration fee?

---

### 13.3 Worker Registration Guarantor Verification (REG-002)

Worker registration must include **two guarantors**.

Each guarantor must provide:
- Full name
- NIN number
- Contact number
- Guarantor photograph
- Photograph showing the worker together with that guarantor

The second guarantor must provide the same information.

There must also be a **group photograph** containing:
- Worker
- Guarantor 1
- Guarantor 2

The worker-registration flow should eventually be organized into clear steps so the applicant can complete these requirements progressively.

**Note:** This augments but does not replace the existing KYC-003 two-guarantor data model (which covers National ID uploads).

---

### 13.4 Worker Backup Contact (REG-003)

Worker registration/profile must contain:
- Primary contact number
- Backup contact number

The backup number is intended to provide an alternative way to reach the worker when the primary contact is unavailable.

**IMPORTANT:** Do not invent whether the backup number must belong to the worker or another person. That detail remains to be clarified later.

**Open Questions:**
- Should the backup contact number belong to the worker or an alternate/emergency contact person?

---

### 13.5 Worker Profile Photo (REG-004)

During worker registration/profile setup:
- The worker selects a profile picture.
- This is the picture that clients will see when viewing the worker.

---

### 13.6 Worker Location Using Device GPS (LOC-005)

Remove the old concept of manually relying on outdated district/location fields such as "Sunside/Sun-side district."

The intended future behavior is:
- Worker enables location/GPS permission.
- The app obtains the worker's device location.
- The worker's location can be used for relevant Skills Exchange functionality.

**IMPORTANT:**
- The implementation must respect Android location permissions and device accuracy limitations.
- Do not claim that GPS is always perfectly exact.

---

### 13.7 Google Maps / Map Usage Minimization (MAP-002)

The general map should **not** be permanently displayed throughout the normal app experience.

Maps should be used only when relevant to an active client-worker interaction, particularly when:
- A client accepts/hires a worker.
- There is an active job.
- Location/map information is actually needed for that job.

This requirement is intended to minimize unnecessary Google Maps usage/cost.

---
### 13.8 Google Maps Fallback for the Active-Job Screen (MAP-003)

**Status: FUTURE / PLANNED / NOT IMPLEMENTED** (documentation only — do not implement now).

Google Maps must **NOT** be a hard dependency for the Skills Exchange job lifecycle. Maps may only
appear on the **active-job screen** — that is, only after a client has accepted/hired a worker and a
job is active. Maps must not appear during ordinary worker browsing or normal app navigation.

If Maps is unavailable for **ANY** reason — missing API key, billing not enabled, SDK initialization
failure, network failure, location/map load failure, invalid configuration, location permission
denied, or any other Maps-related failure — the app must **NOT** crash, freeze, or show an infinite
loading screen. Instead the active-job screen must fall back gracefully to a clear message such as
**"Map location is currently unavailable."** and must provide appropriate actions:

- **Contact Worker** — reusing the project's existing **COMM-001** masked-communication /
  Firestore real-time chat mechanism. This must **not** expose a worker's private phone number, and
  no second communication system may be created if COMM-001 already exists.
- **Continue Without Map**.

Worker GPS location collection must remain **independent** from Google Maps.

Treat Google Maps as a **visualization layer only**. All of the following must remain fully
functional even when Maps is unavailable: accepting a job, starting a job, updating job status,
worker acceptance, client/worker communication, arrival PIN, job completion, notifications, reviews,
payment/escrow, and the dispute flow.

**Acceptance criteria to be satisfied when this is eventually implemented:**

1. Maps are NOT shown during ordinary worker browsing or normal app navigation.
2. Maps are only attempted when a job is active (client has accepted/hired a worker).
3. When Maps fails for any reason the app does NOT crash, freeze, or show an infinite loading screen.
4. Fallback UI displays a clear message (e.g. "Map location is currently unavailable.").
5. Fallback UI provides a Contact Worker action that reuses the existing COMM-001
   masked-chat/phone-masking mechanism.
6. Fallback UI provides a Continue Without Map action.
7. Worker GPS location collection is independent from the Google Maps SDK.
8. All existing job lifecycle features (acceptance, start, status, arrival PIN, completion, payment,
   dispute) work without Maps.
9. API key is managed via secure configuration (manifestPlaceholders / .env), never hardcoded in
   source.
10. Maps initialization is wrapped in a try/catch or equivalent so any SDK exception produces the
    fallback, not a crash.
11. Location permission denial produces the fallback, not a crash or infinite loading.
12. A feature flag or configuration abstraction allows Maps to be enabled/disabled without
    redesigning the active-job system.
13. No new communication system is created if COMM-001 masked-chat already exists.

**IMPORTANT:** This is a future requirement. Nothing above has been implemented. MAP-003 depends on
MAP-002 (the maps-usage-minimization strategy) being understood first.

**Open Questions:**
- MAP-001 already has an unguarded `map.onCreate()` that crashes without an API key (device defect
  D1: `IllegalStateException: API key not found` at `InteractiveMapView.kt:98`). How should that
  crash be reconciled with the active-job screen design?
- Is the COMM-001 masked-chat mechanism already reachable from the active-job context?

---

### 13.9 Community Feature Removal (COMM-002)

The Community feature should eventually be removed permanently.

When implementation begins, the agent must audit and safely remove all relevant:
- Navigation entries
- Screens
- Routes
- ViewModels
- Repository logic
- Entities/data structures where applicable
- PRD/requirements references
- Other obsolete Community-related code

**IMPORTANT:** Do not remove Community during this documentation task.

**Related existing code:** NeighborhoodFeedView, NeighborhoodPostEntity, and related MainScreen navigation.

---

### 13.10 Worker Dashboard Security / Access Control (SEC-009)

A normal Client must NOT be able to access the Worker dashboard.

Worker dashboard access must require that the account:
- Has been registered as a Worker
- Has completed the required worker verification/KYC process
- Has been approved/activated by administrators

**IMPORTANT:** UI hiding alone is NOT sufficient. The eventual implementation must enforce this at the appropriate business/security/data-access layer as well as the UI.

Existing worker KYC, training, approval, and activation requirements must be preserved.

---

### 13.11 Liability Disclaimer (LEGAL-001)

Skills Exchange should include a short liability disclaimer communicating that Skills Exchange is not responsible for work performed by workers or damages caused by workers/clients, subject to applicable law.

The requirement should eventually appear appropriately in:
- Terms & Conditions
- Relevant registration/onboarding areas where appropriate
- Potentially relevant job acceptance/transaction flows where appropriate

**IMPORTANT:**
- Do not invent legal guarantees or claim that the disclaimer eliminates legal responsibility.
- The final legal wording should be reviewed for applicable Ugandan legal requirements before public launch.

**Open Questions:**
- What exact legal wording should be used after Ugandan legal review?

---

### 13.12 Privacy Policy / Terms & Conditions / User Consent (LEGAL-002)

The project will eventually need proper:
- Privacy Policy
- Terms & Conditions
- User consent/acceptance tracking

The legal/product requirements should cover relevant areas such as:
- Data collection and use
- Location data
- Worker KYC/NIN information
- Mobile money/payment/escrow information
- User rights
- Account deletion
- Marketplace rules
- Worker verification
- Jobs
- Messaging
- Ratings
- Disputes
- Prohibited activities
- Account termination
- Liability

**IMPORTANT:**
- Do not invent legal requirements that have not been decided.
- Do not implement these pages or consent tracking now.

---

### 13.13 Preserve Current Authentication/Onboarding Requirements (AUTH-012)

**Do NOT replace or undo the existing authentication/onboarding requirements.**

The existing intended flow remains:

**NEW USER:**
Role Selection → Authentication → Role-specific onboarding → Main App

**EXISTING USER:**
Restore session → Main App

Worker activation/KYC/approval gates must remain intact.

These new requirements are additions to the existing project, not replacements.

---

### Open Questions Summary

**2026-09-17 Feature Connection Audit & 2026-10-15 Multi-Perspective Platform Audit:** Comprehensive audits identified disconnects between backend capabilities and user journey executability. See AUDIT_THREE_PERSONAS.md, AGENT_STATE.md, and TASKS.md for full registers.

The following questions remain unresolved and should be answered before implementation:

1. **What exactly does the UGX 20,000 worker registration fee cover?**
2. **Is the worker backup contact number another number belonging to the worker, or an alternate/emergency contact person?**
3. **What exact payment mechanism will be used for the UGX 20,000 registration fee?**
4. **How exactly will the 5% commission and 5% app fee be calculated/charged in edge cases such as refunds, cancellations, partial payments, or disputes?**
5. **What exact legal wording should be used after Ugandan legal review?**
6. **MAP-003:** How should the unguarded `map.onCreate()` crash from MAP-001 (device defect D1) be reconciled with the active-job screen design?
7. **MAP-003:** Is the COMM-001 masked-chat mechanism already reachable from the active-job context?
8. **Worker Bidding UX:** When a worker taps "Submit Quote", should the UI present a bottom sheet modal capturing hourly rate, estimated hours, and notes, and update the existing JobQuoteEntity immediately?
9. **Cancellation Policy:** When a client cancels a job after worker selection but before work starts, should there be an automated callout fee deduction ($5.00/UGX equivalent) to compensate the worker for travel?
10. **Admin Portal Platform (SELECTED; technical architecture pending):** The user selected a separate web dashboard as the product/platform direction (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed), while keeping Android customer/worker-only. This resolves the Android-vs-web platform choice only; it does not select a framework, hosting/auth design, or authorize an operational dashboard or operator provisioning. The separately approved notice-only Vercel preview project is configured but undeployed because the connector cannot supply Vercel's required first-deployment settings object. Keep PRD `ADMIN-001` `UNVERIFIED` until the approved technical specification/access model and named operator authorization are recorded.

---

## 14. Implementation Phases Overview

The project backlog is organized into **17 Logical Implementation Phases**:
1. Phase 1: Baseline, Infrastructure & Test Stabilization
2. Phase 2: Security, Document Storage & Database Rule Hardening
3. Phase 3: Unified Account Architecture, Roles & Mode Switching
4. Phase 4: Service Taxonomy & Skill Catalog System (125 Services)
5. Phase 5: Client Onboarding & Location Management
6. Phase 6: Worker KYC Verification & Guarantor Engine (2 Guarantors + Document Upload)
7. Phase 7: Verification Lifecycle, Changes-Required & 48h SLA Tracking
8. Phase 8: Worker Training Tracking & Activation Gating
9. Phase 9: Administrative Operations Surface & Verification Queue (DEFERRED; web platform selected, spec/access pending)
10. Phase 10: Core Marketplace, Quotes & Job Types (One-Time & Recurring)
11. Phase 11: Mobile Money Payments & Escrow Engine
12. Phase 12: Location Privacy, Google Maps & AI Services
13. Phase 13: Communication, Safety & Doorstep Safeguards
14. Phase 14: Offline Synchronization & Reliability
15. Phase 15: Production QA & Release Readiness
16. Phase 16: Authentication Hardening & Session Management
17. Phase 17: Future Requirements & Post-Launch Enhancements

---

## 15. Multi-Perspective Operational Requirements (Worker, Client, Administrator)

*(Derived from the 2026-10-15 Codebase & Persona Audit)*

### 15.1 Worker Experience Requirements
1. **Quote Proposal Submission UI**:
   - Tapping "Submit Quote" on `WorkerJobFeedCard` must open a dedicated `QuoteSubmissionSheet` Composable.
   - Form fields: `proposedRate` (number, UGX/hr), `proposedHours` (number), `notes` (text, optional).
   - Wires to `SkillsExchangeViewModel.submitQuote(jobId, workerId, proposedRate, proposedHours, notes)`.
   - Prevents duplicate quote submissions by checking existing quotes for `(jobId, workerId)`.
2. **Mobile Money Wallet Cashout & Disbursement**:
   - In `EscrowWalletSheet`, provide an actionable "Withdraw to Mobile Money" CTA when `releasedBalance > 0`.
   - Confirmation dialog displaying destination phone number (defaulting to profile MoMo number), telecom provider (MTN/Airtel), platform deduction breakdown, and net amount.
   - Triggers backend disbursement callable with fail-closed state tracking.
3. **Turn-by-Turn Job Site Navigation Intent**:
   - Active job card on the worker dashboard must render a "Navigate to Site" button when a job is `ACCEPTED` or `WORKER_EN_ROUTE`.
   - Launches Android `geo:` intent or Google Maps URI with the client's destination coordinates/district.
4. **Worker Dispute Defense & Counter-Evidence**:
   - When a job status transitions to `DISPUTED`, the worker view in `EscrowAndProofSheet` must show a "Submit Dispute Defense" section.
   - Allows uploading counter-evidence photos (before/after work, receipts) and explanatory statement.
5. **Portfolio & Tiered Pricing Customization**:
   - Worker profile settings must support showcasing up to 5 portfolio photos and configuring standard vs. emergency callout rates.

### 15.2 Client Experience Requirements
1. **Job Posting Photo & Video Attachments**:
   - `QuickRequestDrawer` must include an optional media picker (up to 3 photos) before posting a job.
   - Uploads photos to Firebase Storage under `jobs/{jobId}/initial_photos/` and persists URLs to `JobPostEntity`.
2. **Specific Date & Time Appointment Scheduling**:
   - Replace the binary `URGENT` vs `SCHEDULED` toggle with a scheduled date/time picker when `SCHEDULED` is selected.
   - Stores `scheduledDate` (epoch ms) and displays clear appointment windows (e.g., "Tomorrow, 2:00 PM - 4:00 PM").
3. **Street Address, Landmark, & Navigation Notes**:
   - Expand `JobPostEntity` and `QuickRequestDrawer` to accept `streetAddress`, `apartmentSuite`, and `landmarkDirections` in addition to district.
   - Displays doorstep landmark instructions to the assigned worker upon job acceptance.
4. **Self-Service Job Cancellation & Refund Controls**:
   - In `JobPipelineKanban` and `MainScreen`, active jobs in `POSTED`, `QUOTING`, or `ACCEPTED` states must display a "Cancel Job" button.
   - If escrow funds are already locked, triggers the backend refund flow to return funds to the client's MoMo account.
5. **Real-Time Worker Arrival & En-Route Tracking**:
   - Surface `WORKER_EN_ROUTE` status on the client's job tracking screen with estimated arrival status.
6. **Re-Hire Favorites & Voluntary Gratuity**:
   - Add a "Re-Hire Specialist" shortcut on `JobHistorySheet`.
   - Provide an optional tip field (e.g. 5%, 10%, or custom UGX) during final escrow release.

### 15.3 Platform Administrator Experience Requirements (REQUESTED; web direction selected, approval pending)

**Status:** The following are requested operational capabilities, not evidence of a complete or approved operator UI, or approval to expand the current prototype. A limited read-only prototype and server queue callables exist for engineering review; review, activation, dispute resolution, and ticket-update workflows remain unwired, and no production/deployed operator surface is established. The user selected a separate web dashboard (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed); the current Android app remains customer/worker-only. PRD `ADMIN-001` remains `UNVERIFIED`, related audits remain `BLOCKED`, and `REM-132` remains `IN_PROGRESS`. The Vercel notice-only preview project is not an operator surface and has no deployment. Preserve server-side capability checks and audits. Do not expand the prototype into an operational surface, deploy it, or provision operators until the technical specification/access model is approved and named operator authorization is recorded.

1. **Administrative Operations Surface**:
   - If an operator surface is approved, it should connect to the server-authorized verification operations (`getPendingVerificationQueue`, `reviewWorkerApplication`, and `setWorkerActivationStatus`).
   - Enables operators to view applicant details, inspect high-resolution National ID photos, check guarantor verification cards, and toggle approval/rejection/changes-required.
2. **Dispute Arbitration Console**:
   - Interface for reviewing disputed jobs, inspecting client complaint vs. worker defense, viewing uploaded before/after photos and masked chat logs.
   - Action controls to execute `resolveDispute` with split, full refund, or worker release decisions.
3. **Live SOS & Incident Response Desk**:
   - Real-time incident monitor for any job where `isSosTriggered == true`.
   - Displays worker & client contact numbers, GPS coordinates, doorstep address, and rapid emergency escalation options (SMS dispatch / police notification).
4. **Financial Reconciliation & Escrow Ledger**:
   - Financial audit view reconciling telecom transaction IDs, pending escrow float, platform commission balances, and completed payouts.
5. **Dynamic Remote Platform Configuration**:
   - Migrate platform fee percentage (currently hardcoded 10%) and callout fees ($5.00) to Firestore remote config documents.

---

## 16. Independent Review Programme Addendum (2026-11-19)

This addendum does not replace or amend the requirements above. It records the review-only artefacts created on 2026-11-19 and the requirements that evidence shows are **not yet demonstrably met**. Each item must be verified by the named reviewer before it may be treated as delivered.

**Review artefacts:** `ASSESSMENT_REPORT.md`, `REVIEWER_REGISTER.md`, `REVIEW_PLAN.md`, `PRODUCTION_READINESS.md`, `reviewers/*.md`, and PRD phase 18 (`RVW-001`…`RVW-015`).

**Requirements requiring verification (do not assume implemented):**

| Requirement (section) | Observed state | Reviewer |
|---|---|---|
| §5 Worker KYC document privacy and retention | Private storage rules exist; erasure of Storage objects on account deletion is absent | R09 |
| §5/§15.3 Admin review of National ID and guarantor evidence | Capability-gated callables exist; native operator destinations are removed and a limited read-only web prototype exists for engineering review, but it does not implement document review and is not approved for operations. Named operator access/provisioning approval is not established | R06/R15 |
| §9 Escrow lock and verified payout | Server collection/confirmation core exists; release/payout paths have no client caller; refunds absent | R08 |
| §9 Doorstep 4-digit PIN | Plaintext Room field with default `4829`, displayed in clear text, verification accepts a client-supplied expected value and has no attempt limit | R10/R07 |
| §9 Emergency SOS alerts | Incident record and authorization exist; SMS dispatch is a logging stub returning "SENT" | R10 |
| §10 Admin web dashboard | A limited read-only prototype and scoped queue callables exist for engineering review; no approved operational portal or approved architecture/access model exists. Native operator destinations remain removed and the separate web platform direction is selected | R15 |
| §14 Notifications (job/quote/payment) | Client receive path exists; no server-side FCM send found | R03 |
| §15.2 Scheduling, address details, cancellation/refund, re-hire/gratuity | Partial or absent; see TASKS/prd notes | R02/R15 |
| §15.3 Live SOS desk, financial reconciliation, remote fee configuration | Not implemented | R10/R08/R15 |
| Privacy notice, consent records, retention schedule | UI copy only; no DPIA/retention artefacts | R09 |
| Localisation for Uganda/Kenya/Tanzania/Rwanda | English-only inline strings | R12 |
| Accessibility (TalkBack, contrast, touch targets) | Not audited; 59 null content descriptions | R12 |

**Status rule:** until the relevant reviewer report is accepted, these requirements are `UNVERIFIED`, not complete. See `PRODUCTION_READINESS.md` for the release gate.

## 17. Remediation Requirements derived from Review Findings (2026-11-19)

This section adds requirements; it does not replace or relax any requirement above. Each `REM` task implements exactly one consolidated finding (`MR`) and carries its own tests, acceptance criteria and completion evidence in `IMPLEMENTATION_ROADMAP.md` §4. All tasks are `NOT_STARTED`; nothing here is delivered.

| Requirement group | Tasks | Requirement statement | Status |
|---|---|---|---|
| R01 | REM-001, REM-003, REM-004 | Compilation, modular boundaries and removal of dead/duplicate configuration | PARTIAL — REM-001 done (CI compiles and tests on every push); REM-003 and REM-004 not started |
| R02 | REM-054, REM-073 | Android lifecycle, process-death survival, permissions and onboarding wiring | DONE — REM-073 removed CALL_PHONE, REM-054 moved the two forms to rememberSaveable |
| R03 | REM-002, REM-009, REM-021 | Backend build integrity, deploy gating, webhook authentication and reconciliation | IMPLEMENTED (REM-002 complete; REM-009 predeploy done, deploys unverified; webhook auth/re-query in place, webhook throttle open) |
| R04 | REM-046, REM-047, REM-048, REM-049, REM-050 | Schema export, tested migrations, exact money representation and bounded reads | IMPLEMENTED (schemas exported, all migrations executed in CI, wallet money in minor units; job-pricing fields still Double; on-device upgrade unverified) |
| R05 | REM-051, REM-033, REM-052, REM-053 | Server-held integration secrets, non-fabricated AI output, contract tests and real channels | IMPLEMENTED (REM-051/033/052 complete: Gemini and Africa's Talking keys server-side, no fabricated AI output, Airtel/card no longer offered, suspend-only client, typed contracts for all 17 callables; REM-053 partial — contract tests exist, no real Maps key can be supplied here; deploy and live provider traffic unverified) |
| R06 | REM-022, REM-023, REM-024, REM-025 | Firebase-backed identity, admin claim lifecycle, re-authentication and account linking | IMPLEMENTED (REM-024 complete: server-authoritative deletion that purges Firestore and Cloud Storage before the Auth user, counted progress, in-app re-authentication, push-token cleanup; REM-025 code complete (linkWithCredential, collision shown as a conflict) but its E2E link log needs a Firebase project, so one-uid-per-person is unverified; REM-022/023 retain their earlier verification-pending state — no project, no deploy) |
| R07 | REM-010, REM-011, REM-012, REM-013, REM-014, REM-015, REM-016, REM-017, REM-018, REM-019, REM-020 | Closed public reads, least-privilege rules, bound storage writes, backups and App Check | IMPLEMENTED (doorstep PIN server-held with hash + lockout and no client comparison; escrow/money/PIN fields pinned by rules, client withholds them; owner erasure rules restored; App Check enforced on all 28 callables and installed client-side; R8 + shrinking enabled; avatars require a session; REM-019 now has 17 executable emulator rules tests in CI. Not verified: no deploy — production rules are unchanged; App Check has never attested; no release APK was built; Storage rules are only structurally checked; REM-017 stays IN_PROGRESS until a project validates a token) |
| R08 | REM-026, REM-027, REM-028, REM-029, REM-030, REM-031, REM-032 | Server-authoritative release, refund, fee, escrow transitions, ledger and reconciliation | IMPLEMENTED (the escrow release now disburses through the provider before the job is marked released, one `submitDisbursement` core serves release, material advance and wallet cashout, and a provider failure leaves the escrow funded; the wallet has a server ledger and balance (`wallet_entries` + `wallets/{uid}`) with `getWallet` / `requestWalletCashout` / `cancelWalletCashout`, an atomic cashout reserve, a UGX 5,000 minimum, UGX 2,000,000 and three requests a day, a verified destination and a 24-hour re-verification cool-off; the material advance is authorized before any write and paid from the job's materials budget with a server-resolved payee; the 10% fee is an immutable, validated per-job `platform_fees` record; hourly `reconcilePayments` / `reconcileRefunds` sweeps settle, flag and report; refunds are polled and partial refunds reduce the escrow while keeping the remainder payable. Not verified: no MTN sandbox call was ever made — payment correctness is code-verified and provider-UNVERIFIED; no deploy, so the new callables, schedules and rules are not live; the sweeps have never run against real data; a release pays Mobile Money directly, so its wallet line is a statement, not a withdrawable balance) |
| R09 | REM-041, REM-037, REM-042, REM-043, REM-044, REM-045 | IMPLEMENTED (5 of 6 tasks DONE with round records: erasure is server-authoritative and counted, the notice is truthful, retention purges are dated, consent/DSAR and NIN minimisation landed; **REM-037 (preserve complaints when deleting an account) is still NOT_STARTED** — the story file records the gap) |
| R10 | REM-034, REM-035, REM-036, REM-038, REM-039, REM-040 | PARTIAL (2 DONE, 2 VERIFICATION_PENDING, 2 NOT_STARTED per prd.json: real SOS dispatch and the server-side PIN change are written but never exercised against FCM or a provider, so they are VERIFICATION_PENDING; guarantor and identity checks are DONE; SOS throttling/audit and reachable admin escalation are still NOT_STARTED) |
| R11 | REM-064, REM-065, REM-066 | PARTIAL (1 of 3 DONE: the Android suite now compiles and runs in CI — 494 tests — and the rules, migration and handler suites execute there; coverage/E2E and reproducible evidence remain IN_PROGRESS because the evidence lives in CI logs a reviewer has to fetch) |
| R12 | REM-055, REM-056, REM-057, REM-058 | IN_PROGRESS (all four landed in R12 — labelled controls, typography and localisation, formatted money and errors, UI test hooks — and all four are recorded IN_PROGRESS rather than DONE: they are proven by static guards and unit tests, not by a device) |
| R13 | REM-059, REM-060, REM-061, REM-062, REM-063 | Telemetry, offline replay, push, bounded resources and SLOs | PARTIAL (R13: the offline queue drains with a retry cap and a dead-letter, three sample JPEGs are re-encoded from 2.0 MB to 181 KB with a budget guard, and CI now assembles the R8 release — APK 6.3 MB, mapping 679,287 lines; every callable declares a timeout and memory and provider reads retry with bounded backoff; SLOs are specified in docs/ops/RELIABILITY_AND_PERFORMANCE.md but no telemetry SDK, no alert, no Baseline Profile and no circuit breaker exist, and REM-061 push is untouched — see prd.json status_note per story) |
| R14 | REM-005, REM-006, REM-007, REM-008 | CI, portable builds, signed releases, dependency hygiene and deploy safety | PARTIAL (R14: CI is 6 + 2 jobs including a new supply-chain job and an Android Lint gate; five tracked artefacts and the last ignore rules are gone with a hygiene guard; firebase-admin 12 and firebase-functions 6 through its v1 entry point with 0 high and 0 critical advisories; version.properties owns the version and a keyless release fails with a readable message; an SBOM and licence inventory are produced and gated; deploy and rollback are documented. Not done: no deployment, no staging project, no rollback drill, no Play upload, 28 moderate advisories recorded not resolved - see prd.json status_note per story) |
| R15 | REM-067, REM-068, REM-069, REM-070, REM-071, REM-072 | IMPLEMENTED (all six DONE with R15 evidence: 112 code-inspection claims moved to UNVERIFIED, one status vocabulary enforced in CI with TASKS.md cross-checked row for row, a 27-area coverage table over all 185 stories, portable and truthful onboarding docs, and 22 root scratch files removed. Nothing deployed, nothing run on a device) |

**Status rule:** a `REM` task may move to `DONE` only when its roadmap acceptance criteria are met and a
`verification_note` beginning `evidence:` is attached — enforced by `scripts/check_story_status.mjs`, which
also fails if this table and `prd.json` disagree. The roll-up in this table is a summary of the story file,
not a second source of truth. Runtime-only evidence that cannot be produced must leave the task at `VERIFICATION_PENDING`.

---

## 18. Remediation Implementation Status (2026-11-19)

This section records implementation evidence only; it does not change any requirement above and
does not declare the product production-ready.

| Task | Requirement area | Implementation | Verification |
|---|---|---|---|
| REM-011 / REM-022 | Phone identity (§3, §13.3) | OTP runs in `sendOtp`/`verifyOtp` callables; successful verification mints a Firebase custom token; no Africa's Talking credential in the client or repo | Server policy unit-tested (128 backend tests); real-project signup test and key revocation outstanding |
| REM-012–015 | Access control (§8, §10) | Single SOS rule with job guard; notifications/MoMo ledger client-create denied; storage authorized from the job document; quotes limited to participants | Requires rules emulator run |
| REM-016 | Privacy (§8) | Cloud backup and device transfer disabled/excluded for all data domains | Requires device restore test |
| REM-006 | Build reproducibility | No machine-local paths; one Java 11 toolchain; executable wrapper | Requires Gradle build |
| REM-051 | AI transcription (§9) | Server-side callable, validated output, explicit client error | Requires deployment and Android build |
| REM-069 / REM-072 | Documentation (§17) | Relative links; document precedence map | Checkers pass locally |

Open items from this slice: REM-023–025 (identity/admin), REM-026–032 (money), REM-034–040
(safety), REM-005/007/008 (CI, signing, dependency advisories) and the Android compilation task
REM-001, which still needs a JDK and Android SDK to verify.

### 18.1 Third wave-0 increment

- **REM-021:** callback authentication (shared secret header `x-momo-webhook-secret` or
  `x-callback-secret`), five-minute freshness window and per-reference rate limit. Configuration:
  `MOMO_WEBHOOK_SECRET` may hold a comma-separated rotation list; without it callbacks are refused.
- **REM-039:** guarantor reuse flags are returned by `getPendingVerificationQueue` under
  `riskFlags`; the admin UI still has to display them.
- **REM-070:** `docs/traceability.md` maps 18 requirement IDs to code and tests; four requirements
  remain without any automated test (`REQ-ACC-02`, `REQ-LOC-01`, `REQ-TRAIN-01`, `REQ-SEC-01`).
- **REM-005:** CI covers backend build/tests, documentation checkers and secret scanning; Android
  and rules jobs are not yet part of the pipeline.

### 18.2 Fourth wave-0 increment

- **REM-044:** account consent is recorded server-side with a dated policy version and three
  grants; the owner can read but never modify the receipt. `exportMyData` provides the DSAR export
  and strips third-party guarantor identifiers. Processors and the 30-day SLA are published in
  `docs/privacy/`. In-app consent capture and export UI remain outstanding.
- **REM-049:** Room list queries are capped and a static checker prevents new unbounded queries.

### 18.3 Wave 1a: emergency dispatch

- **REM-034:** SOS events are delivered by SMS through Africa's Talking to the user's emergency
  contact and to `SOS_DISPATCH_NUMBERS`; the incident records the real outcome. Required
  configuration: `AFRICASTALKING_API_KEY`, `AFRICASTALKING_USERNAME`, optional
  `AFRICASTALKING_SENDER_ID`, and `SOS_DISPATCH_NUMBERS`.
- **REM-035:** the same incident pushes to the FCM topic `sos_dispatch`.
- Neither channel is verified against a live provider in this environment.

### 18.4 Wave 1b: server-side operator authorization and claim provisioning

**Current branch scope:** `getAdminAccess` and capability-gated callables remain backend contracts. A limited read-only web prototype and scoped queue callables now exist for engineering review; they do not constitute an approved or deployed operational dashboard, nor do they establish the requested technical architecture/access specification. The user selected a separate web dashboard (`D-2026-11-24-87`; its date label is inferred from session metadata and was not explicitly confirmed); Android remains customer/worker-only. PRD `ADMIN-001` remains `UNVERIFIED` pending approved technical specification/access and named operator authorization. The notice-only Vercel project exists but is undeployed; no operator accounts/roles or production dashboard were provisioned.

- **REM-023 / SEC-011:** the backend access response is provided by `getAdminAccess`. There are exactly
  **two** known writers of the administrative custom claims, and neither may produce a legacy-only
  administrator by accident:
  1. the `assignAdminRole` callable -- a server-side role-change path gated on `role.assign`, with `canChangeRoles`
     refusing self-edits and non-super_admin grants of `super_admin`;
  2. `scripts/grant-admin.cjs` -- the out-of-band path, for an account with no administrator yet.
  The script writes **both** `admin` and `adminRoles`, validates role names against the server's own
  seven, refuses an all-roles grant unless `--allow-legacy-roles` is passed with a reason, requires
  `--i-understand-super-admin` for that role, prints a diff and demands confirmation, reads the claims
  back after writing, and records before/after role sets in an immutable `admin_audit` row only once
  the read-back matches. It revokes refresh tokens so the claim takes effect on the next token refresh.
  It requires a Firebase Admin service account and `ADMIN_ACTOR`; `ADMIN_REASON` is required for a
  change. **The file was `grant-admin.js` and could not execute**: the repository root is
  `"type": "module"` and the script used `require`, so running that `.js` path died with
  `ReferenceError: require is not defined` before reading a single argument. Renamed to
  `scripts/grant-admin.cjs`, which is the path to run.
  See `docs/security/ADMIN_ROLE_PROVISIONING.md` for the procedure.

### 18.5 Wave 1c: session security

- **REM-024:** destructive owner deletes require authentication within the last five minutes
  (`auth_time`), and logout revokes refresh tokens server-side. The client blocks account deletion
  on a stale session. Verification against a live project is outstanding.

### 18.6 Wave 1d: README accuracy

- **REM-071:** the README no longer claims an Airtel Money integration or a completed/approved operational admin dashboard. It identifies the limited local read-only prototype and states that approved technical specification/access and named operator authorization remain pending. A checker enforces the caveat and links.

### 18.7 Wave 1e: money path

- **REM-026:** escrow release is invoked by the client completion flow, but the server decides the
  amount and wallet from its own records and pays once per job.
- **REM-027:** refunds are provider requests against a settled collection; a failed request is never
  presented as a refund. Verification against the MTN sandbox is outstanding.

### 18.8 Wave 1f: payout and pricing integrity

- **REM-028:** the device no longer fabricates a payout or a DISBURSED status; it reads the server's
  payout record. Provider confirmation remains unverified here.
- **REM-029:** the platform fee and grand total are computed and enforced server-side before any
  collection; the client keeps a display-only estimate.

### 18.9 Prompt-4 R01: architecture remediation

- **Single gateway:** the ViewModel owns one `FirebaseService`, injected into the repository; UI
  identity reads use `currentAuthenticatedUid()`.
- **Guards:** `scripts/check_architecture_guards.mjs` fails if a second gateway, a UI bypass or the
  duplicate root manifest returns.
- **Decomposition:** a five-slice roadmap is recorded; the split itself is still outstanding.
- **Limitation:** Android compilation and unit tests remain unexecuted here, so R01 is implemented
  only in part and is not verified.

### 18.10 Prompt-4 R01: build restored and reviewer completed

- The Android client now compiles and its JVM suite passes (355/355) on a GitHub runner; the
  remediation sandbox cannot reach Google Maven, so the workflow is the evidence source.
- 186 compile errors were fixed, including a spliced `QuickRequestDrawer.kt`, an invalid Room
  `converters` argument, a missing `JobPostEntity.apartmentSuite` column and duplicated onboarding
  state.
- The Java toolchain moved from 11 to 17 (compile) with a Java 21 test launcher, because Robolectric
  cannot run on Java 11.
- R01's decomposition roadmap is recorded; the code split remains outstanding work for later slices.

### 18.11 Prompt-4 R02: Android client completed

- Escrow release is server-confirmed; the client can no longer write `RELEASED_TO_WORKER` or show a
  payout success on its own. Cash settlement is recorded honestly as an acknowledgement.
- Money and SOS actions are single-flight; onboarding state survives recreation; SOS no longer
  fabricates a location; identity surfaces set `FLAG_SECURE`.
- Compose UI tests now cover onboarding (incl. state restoration), job posting, quoting and escrow
  gating and run in CI on the JVM.

## 19. Master Audit, Tasks 43 and 44 (2026-12-11)

The master production-readiness assignment (2026-12-11) restated Task 43 and Task 44 with the detail
below. Both are recorded here as product requirements; their implementation state is in `prd.json`
(REM-146, REM-147) and is **not** a claim of production readiness.

### 19.1 Task 43 — in-app bug reporting

A person must be able to report a defect **from inside the app**, reachable from the hamburger menu under
Help & Support, and receive something they can quote back.

- Fields: title, description, and a category. Screenshots and comments are part of the requirement;
  screenshots are **not yet built** (REM-135).
- Automatic diagnostics: app version, Android version, device model, time, current screen, last error
  code, crash reference, network type. **Never** passwords, OTPs or payment secrets — the server holds the
  allowlist and redacts secret-shaped values, so an old APK cannot bypass it.
- A unique reference per report, in an alphabet that can be dictated (no `0`/`O`, no `1`/`I`/`L`).
- Statuses the reporter can see: Received, Under investigation, Fixed, Closed. The delivered vocabulary is
  larger and states "we could not reproduce it" honestly rather than closing silently.
- Bug reports are **separate from safety incidents and from disputes**. A defect is not an emergency and a
  dispute is a disagreement between two parties; conflating any two of them loses the urgency of the first.

### 19.2 Task 44 — hamburger grouping and Suggest an Improvement

- The hamburger is grouped rather than one flat list. Sections carry labels and every **useful entry is
  preserved** — reordering is acceptable, removal is not.
- Help & Support contains **Report a Bug** and **Suggest an Improvement**.
- An improvement suggestion is a **distinct product concept** from a bug. It carries no repro steps and no
  severity, it must not inherit a defect triage SLA, and the reporter may honestly be told an idea is not
  planned. The record and its statuses are separate from `bug_reports`.
- Neither path may hold real credentials; both inherit the same redaction.

### 19.3 Task 49 / Task 50 constraints restated (unchanged)

No record download and no financial statement download in Task 49. No general-purpose data download in
Task 50. Identity changes continue to go through the Task 19 correction process. Clients and workers both
remain **free to register**; no charge is introduced without approval.

## 20. Full-system completion implementation mission (2026-11-24)

This additive section supersedes earlier documentation-only restrictions for the active completion
assignment, not the approved business/security policy. The original requirements and 342 prior PRD
stories remain intact. The source of truth for progress is `prd.json` FULL-001–FULL-050, with additional
independently confirmed findings registered separately (FULL-051: push must not equate provider success
with escrow application).

| Stories | Required connected workflow |
|---|---|
| FULL-001–007 | Canonical payment/evidence contracts, initiation, reservation, verification, atomic escrow application, recovery and actual provider verification |
| FULL-008–020 | Automatic/manual reconciliation; refund eligibility/idempotency/execution/status/recovery/atomic effects; payout execution/recovery; approved advance treatment; atomic disputes; immutable integer ledger |
| FULL-021–028 | Authoritative quote pricing/submission/acceptance; complete job sync; present dispatch eligibility and pause; real provider directory; non-invented location; durable notifications |
| FULL-029–035 | Reliable/paginated chat; executed secure recovery; incapacity lifecycle/reference/clocks; capability-gated backend and Android operator workflow |
| FULL-036–041 | KYC payload and resubmission; authoritative training; complete client-write audit; transactional dispute boundary; authentication audit |
| FULL-042–047 | Complete/recoverable export; complete deletion blockers and server discovery; starvation-free retention and one approved category policy |
| FULL-048–050 | Meaningful instrumentation, cross-system integration and factual final readiness verification |
| FULL-051 | Neither settlement push text nor Android UI may infer escrow application from provider SUCCESSFUL; old payloads default to unapplied, and old APKs must not receive an unsafe success push |

Every FULL story records problem/root cause, affected files, implementation, acceptance, unit,
integration/security tests, results, limitations and dependencies. Lifecycle: NOT_STARTED,
INVESTIGATING, BLOCKED, IMPLEMENTING, TESTING, COMPLETED, VERIFIED_EXTERNALLY. Legacy statuses remain
unchanged. COMPLETED requires connected workflow evidence, passing relevant checks and no concealed
blocker; VERIFIED_EXTERNALLY additionally requires actual dated external-environment evidence.

Financial authority stays on the backend. No deployment, provider calls or switch enablement is
implied. Approved 5% commission + 5% maintenance on labour only, zero customer fee, integer UGX and
existing rounding remain unchanged. Timeout is uncertainty, not failure; no uncertain operation may be
retried as a new transfer. Legal periods, advance offsets and partial-refund fee treatment must not be
invented. Sandbox tests are never production verification. Current verdict remains NOT READY.

### 20.1 Completion iterations 4–5: current eligibility and refund evidence

- Dispatch acceptance must recheck the current worker skill, fresh coordinates, contact radius and
  block relationship in both directions within the assignment transaction. A revoked dispatch opt-in,
  missing poster, self-assignment, malformed identifier/attempt or failed block lookup cannot assign.
  A person must not learn who blocked whom from the refusal. Cross-job worker exclusivity remains a
  requirement, not a claim delivered by these checks.
- An automatic refund outcome must be tied to the exact refund operation by a verified server-side
  refund adapter. Collection success or failure is not refund evidence. Success additionally requires
  an exact positive whole-UGX amount and explicit currency; absent/coercible/malformed evidence needs
  reconciliation. Internal adapter tags do not authenticate a provider response. FULL-013 remains
  blocked on a verified refund-specific adapter; financial gates stay off.

### 20.2 Completion iteration 6: contact authorization and connected notification defects

- FULL-025 discovery must honor both top-level block directions and fail closed on errors or an
  incomplete bounded lookup. Push, immediate SMS, queue insertion and queued delivery require current
  job/provider/attempt/user consent plus both blocks, not only historical candidate membership. A
  retried transaction must never send externally. This is point-in-time authorization, not atomic
  external delivery. Closed/assigned/paused/expired jobs and declined/expired offers cannot contact.
- FULL-052 is a separate confirmed defect: canonical REQUESTED/QUOTED jobs must reach the same SMS
  lifecycle policy as local POSTED/QUOTING; later/unknown states remain refused. Pure-policy legacy
  OPEN compatibility must not expand authoritative dispatch eligibility.
- FULL-053 is a separate confirmed defect: 90-second default SMS fallback cannot fit a default
  25-second attempt with minute sweeps. Implement a coherent scheduling design and virtual-clock
  connected test; do not silently extend or revive acceptance windows. At iteration6: NOT_STARTED;
  see §20.3 for the continuation.
- Mission now has 53 additive stories (FULL-001–053); 342 original story objects remain unchanged.
  Broader preferences, durable delivery/history, cross-job exclusivity and actual emulator/Android
  verification remain requirements. No provider success or production readiness is inferred from fakes.

### 20.3 Completion iteration 7: deadline-aware push-first fallback

FULL-053 is TESTING. After push attempt, a fallback delay plus one nominal sweep must fit strictly
before the original authoritative deadline to enqueue. Otherwise the already-permitted SMS is
attempted immediately, under unchanged contact/consent/block/cost controls. A recorded decline stops
fallback. No25-second default offer,90-second generic delay or minute schedule is extended. New queue
rows pin attemptDeadline; late/retried rows expire rather than revive it. Legacy rows still require
current-attempt authorization. Earlier SMS for short windows is an explicit timing change, not a
transport-delivery guarantee; no provider/handset latency or actual scheduler SLA is claimed.
Virtual-clock tests cover default/long offers, enqueue/send/accept/expiry/decline/opt-out/cancellation/
uncertainty. Real connected environment verification and durable recovery remain open.

### 20.4 Completion iteration 8: authoritative initial KYC evidence

FULL-036 uses submitWorkerKyc rather than broadening Firestore client writes. Caller supplies photos,
DOB and affirmation only; auth owns UID, server owns status/timestamps. Existing age policy and
private-path shape validation apply. New transaction creates an initial application for an existing
account; identical pending receipt retry is read-only, changed/reviewed/legacy evidence never replaced.
Timeout means unconfirmed, not proof no server write. Android must check the actual callable receipt.

FULL-054 independently tracks operator queue compatibility: new submissions write canonical
status/submittedAt plus legacy compatibility fields and must be returned by the actual protected
queue reader. Legacy backfill/reconciliation remains open. No blob existence, full-document/identity
validation, approval, training or activation is inferred by filing. FULL-037 resubmission and FULL-038
training remain unimplemented in this iteration. Mission54 stories; both new implementations TESTING,
no whole-system completion or external verification claim. Rules/fees/payment flags unchanged.


### 20.5 Completion iteration9: bounded changes-required correction

FULL-037 must accept only authenticated owner evidence for the exact current CHANGES_REQUIRED
review revision. Owner state lookup takes no account selector. Server rechecks owner/account/status/
revision transactionally and atomically preserves review attribution/time/feedback in protected
correctionReceipts while replacing evidence and returning canonical queue status/timestamps to
SUBMITTED. Existing approved/rejected decisions stay closed; stale operator/correction races cannot
overwrite decisions. Exact unchanged still-pending correction retry is read-only; a reviewed or
changed-evidence retry must not claim a current pending submission. No automatic uncertain re-upload.
Android must fetch authority before upload, distinguish lookup failure from absence and pass the
revision through a typed callable. No direct-client rule broadening, approval, training or activation.

Keep history on the existing protected parent to avoid new orphan descendants. Archive review
metadata/fingerprints, not extra DOB/photo copies.32-receipt technical bound fails closed for operator
assistance without erasing history. Existing retention/account-rights policy remains unchanged;
actual lifecycle/Firestore/Android/App-Check/Storage/operator verification is still required. Local
fake concurrency is not production evidence. FULL-037 TESTING, FULL-038 open; NOT READY.


### 20.6 Completion iteration10: training status authority and honest local study

FULL-038 first slice must not treat local module ticks, Room COMPLETED, elapsed device time or a
profile flag as evidence of the required2–3 day programme. A read-only authenticated/App-Check
owner endpoint accepts no selector/completion evidence and projects only canonical server training
status. Missing is NOT_STARTED, malformed is UNCONFIRMED, read failure cannot fabricate either
completion or absence. No write/activation/certification authority is granted to this endpoint.

Android finish becomes server readback, not a local completion write/eligibility notification. Exact
server completion may cache the training fact; unknown/offline must not retain a self-written grant.
Use typed strict response parsing, account/latest-response guards and UID-keyed study queries. Label
module ticks as local notes, not enrolment or verified training, and require separate operator
activation. Keep Room schema/history and backend/rules activation policy unchanged.

This is partial implementation, not completion: connected authoritative course/version/assets,
attendance/assessment evidence, required duration, operator certification, server recording and
real Android/Firestore/App-Check execution remain unfinished/unverified. FULL-038 IMPLEMENTING;
no curriculum or financial policy is invented. Full-system verdict remains NOT READY.


### 20.7 Completion iteration11: atomic activation prerequisites and audit

FULL-055 requires exact authoritative KYC APPROVED/training COMPLETED at the provider activation
commit, existing verification.review authority, and strict worker-id/decision/reason request. Provider
version, KYC/training reads, grant and durable audit share one transaction; failed audit cannot expose
a grant. Preserve competing provider safety updates. Eligible active retry revalidates and writes
nothing. Unknown commit response must not claim rollback, no change or definite refusal; reconcile
as UNCONFIRMED without overwriting concurrent decisions. Suspension retains user.suspend authority
and conditional compensation. Android validates the bound receipt and reports unconfirmed honestly.

Postcommit notification failure does not undo grant/audit; read-only retry is not notification
recovery. Durable notification delivery, privileged direct provider-write bypasses, actual Firestore
isolation, Android/operator/device and deployed checks remain open. FULL-055 TESTING, not completion
of FULL-038 required programme/duration/operator certification. No new training policy or writer,
no rules/fees/flags/provider/deploy change; NOT READY.


### 20.8 Completion iteration12: durable in-app activation notice

FULL-055 follow-on supersedes §20.7's postcommit notification gap for newly handled activations.
Persist existing in-app ACTIVATED notification with grant/audit in one transaction; allocate one
reference per invocation outside callback retries. Notification persistence failure must deny the
new grant, not commit an unnotified activation. Unknown commit remains UNCONFIRMED, never rollback;
a lost successful response leaves grant/audit/notice intact. Eligible active retry is read-only and
preserves read state, including legacy rows missing a note (no inferred/backfilled decision). A later
activation after suspension gets a separate notice. Text records a past activation and requires
checking current state, not guaranteed current eligibility after intervening safety changes.

This proves persistence only when verified: no push delivery/consumer/handset receipt assertion.
Real Firestore, Android/operator/deployed execution, historical note reconciliation, suspension
notification recovery and privileged direct provider-write bypasses remain open. FULL-055 TESTING;
FULL-038 programme/duration/operator completion unfinished. No rules/fees/flags/provider/deploy
change; NOT READY.


### 20.9 Completion iteration13: provider client catalogue boundary (FULL-039)

Direct provider creates/updates require document owner and only eight ordinary catalogue keys;
payload id matches owner id. No privileged-client override, self-issued verified-resident badge,
trust/reputation/safety field write or client deletion. Admin SDK server decisions/aggregates bypass
rules as before. Android mirror is current-owner-bound, omits trust flag, uses merge and propagates
cancellation. Server erasure is the only path for decision-bearing row deletion and remains under
separate incomplete privacy/financial acceptance. Updated client precedes restrictive rules; old
APK payloads with isVerifiedResident will be refused. Historical forged trust data is not reconciled.
FULL-039 IMPLEMENTING: other direct sinks, prerequisite provenance, Storage/dynamic paths and actual
rules/Android/deployed verification still open. No blanket completed-audit claim.

### 20.10 Completion iteration14: authoritative dispute filing, no document replay (FULL-040)

Migrate live filing to existing server callable. Only jobId/category/description accepted; server
derives parties and returns bound job/reporter/respondent/status/id/deadline receipt. Exact parsed
receipt permits local projection, not local status/notice fabrication or local duplicate authority.
UID/latest-response guards prevent wrong-account/late UI; unknown response is unconfirmed and may
have committed. A confirmed server case remains confirmed even if its local projection fails.
Unsupported attachment requests refuse visibly, never silently drop evidence. Direct dispute
create/update/delete denied to all clients, including operators; reads retained, Admin SDK unaffected.
Retire legacy mirror/create/local-only decisions and preserve legacy pending work FAILED, no replay,
no deletion, no invented delivered/absent case. Historical reconciliation requires separate workflow.

Rollout backend receipt first, client migration second, rule restriction last after real tests. This
is not FULL-019 financial settlement/payout/freeze serialization, evidence intake, full server case
readback, unknown-id recovery, durable notification delivery or Android/real Firestore verification.
FULL-040 IMPLEMENTING; overall NOT READY. No financial/retention policy, fees or flags changed;
no provider/deploy call, commit or push. Only provider/dispute client permissions narrowed.


### 20.11 Completion iteration15: bounded retention scan progress (FULL-046)

The authoritative daily schedule must not repeatedly read only a held/already-minimised first page.
It now reads at most200 due documents/category/run in(timestamp,full-path) order from server-only,
policy-bound metadata. Only a completed page advances via checkpoint-version CAS; a short/empty page
wraps to a versioned null boundary so holds/backdated data are revisited. Fully blank marked records
preserve original redactedAt, with separate counts; markers alone never exempt fields. Hold lookups
respect the combined30-disjunction bound, retain on lookup failure, and index config is provided.
Invalid cursor schema/policy/path refuses before any action; no content is copied into progress.

14 compiled/fake cases pass,2654/2654 backend,446callable; four compiled probes rejected/restored.
2 real-Firestore+1 checkpoint-rule cases WRITTEN NOT RUN locally. No periods/actions/blank-field list
changed, no legal policy approval inferred (FULL-047 BLOCKED). No exactly-once/source-hold
serialization, undated-record coverage, deployed-index readiness or latency SLO claimed. Cursor paths
can include a phone-keyed OTP boundary; all clients remain denied. FULL-046 IMPLEMENTING,37 NOT_STARTED/
4 BLOCKED/5 IMPLEMENTING/9 TESTING/0complete/external. NOT READY. No new commit/push/deploy/provider call.


### 20.12 Completion iteration16: immutable stored quotes for clients (FULL-039)

All client update/delete to job_quotes must be denied, including oversight-capable/legacy admins,
role-scoped admins and a freshly authenticated author. Job oversight is not a server decision/audit
boundary; authentication freshness does not authorize erasing accepted terms. Read/create expressions
are unchanged and server Admin SDK blocked-contact cleanup/account erasure remain unaffected. The
live Android submit/respond path remains Room-only; a server arithmetic response is not canonical
acceptance. No new quote decision, withdrawal or operator endpoint is invented by this narrowing.

4 new SOURCE contracts1pass3fail->4pass; restored source mutations1/1failure.3 new real rules cases
plus2 strengthened unsafe success expectations WRITTEN NOT RUN locally. Backend2658/2658,
446callable subset, unchanged core coverage floor. Source checks do not evaluate actual rules.
FULL-039 stays IMPLEMENTING: legacy creation schema/status/extra fields, read roles, historical
quotes, other sinks and actual integration unfinished; FULL-024 remains unimplemented. No pricing/
fee/flag/retention/training policy change.37/4/5/9 mission lifecycle counts, none complete/external;
NOT READY. No new commit/push/deploy/provider call, no claim the backlog is exhausted.


### 20.13 Completion iteration17: proposal-only quote create (FULL-039)

The remaining client quote-create grant must not bypass denied updates by creating pre-decided
state or arbitrary authority fields. It now invokes a13-key proposal allowlist, explicit PENDING,
matching optional document id, optional integer0 response, typed display/time metadata and safe
numeric representation (positive integral minor total and bounded positive rate/hours, ceiling
9007199254740991). Existing KYC/open-job/actor/moderation/licence/fee-stamp predicates retained;
read and update/delete rules unchanged. No new decision, withdrawal, operator or Android Firestore
writer is invented; SDK server cleanup unaffected. This is not rate*hours arithmetic or proof of
client timestamp/policy provenance, actual business limits, canonical receipt/selection or consent.

5 added SOURCE cases4pass5fail->9pass,6 source probes1failure each restored;3 real rules cases with
positive actor/payload controls WRITTEN NOT RUN locally. Backend2663/2663,446callable, unchanged
core floor. FULL-039 IMPLEMENTING, FULL-024 authoritative workflow and remaining read-role/history/
block-consent/other sinks/integration open. No policy/fee/flag change, commit/push/deploy/provider
call. Mission37NOT_STARTED/4BLOCKED/5IMPLEMENTING/9TESTING, none complete/external. NOT READY.


### 20.14 Completion iteration18: server-owned KYC/training decisions (FULL-039)

KYC and training decision records now deny every client create/update/delete, including legacy
and role-scoped admins and freshly authenticated owners. Legacy KYC creation bypassed callable
age/private-path/queue contracts; reviewer updates bypassed audited review, while direct deletion
could erase a decision and enable delete/recreate. Document-read capability is not write authority.
Owner/canReadKyc reads and approval vocabularies are unchanged. Existing Admin SDK KYC submit/
resubmit/review/guarantor mirror and account-erasure paths remain unaffected; their separate gates
are not certified by rules bypass. Android KYC intake/correction already invokes callables and
training status uses getMyWorkerTrainingState; only stale Android comments changed this slice.

No production training completion writer exists. FULL-038 programme/evidence/operator workflow
remains unfinished: denying the client backdoor does not implement certification. No endpoint,
programme/duration/fee/retention policy or operator authority invented. Old manual admin-client
writes and individual decision deletion will intentionally fail. Real rules, callable/operator
compatibility and erasure/hold acceptance must precede rollout; no deploy authorized.

6 new SOURCE contracts: baseline2pass4fail ->6pass. Six rules-source mutation probes restored
reviewer writes separately: KYC create/update/delete failed1/2/2 tests, training each failed1; exact
bytes restored. Vocabulary guard retires the dead legacy client helper, requires explicit complete
mutation denial with no in-block override and matching server approval readers/writer;16 selftests
include legacy half-fixes, comment-only denial, override and transactional-reader drift. This narrow
source check is not a rules compiler/evaluator or overlapping-wildcard proof. Kotlin invariant
expectations and4 real-rules unsafe success expectations updated.3 new real rules cases cover
legacy/all7 role claims, owners/strangers, own-path intake, decision rewrite/delete, unchanged reads
and rules-disabled server controls; WRITTEN NOT RUN locally (no Java/JDK). Kotlin also UNRUN.

TypeScript build and2669/2669 backend=2223core+446callable pass,0fail/skip. Core coverage floor
passes unchanged96.68/90.46/96.48 (line/branch/function). Rules discovery now226total/213runnable/
13Storage-gated, not a local execution claim. Prior merged PR236 CI does not verify these local
iterations. FULL-039 IMPLEMENTING, FULL-038 unfinished, overall NOT READY; actionable backlog
remains. No commit/push/merge/deploy/provider call. All retention/proposal changes preserved.
Remaining: real rules/handler/Kotlin/operator acceptance, historical decision reconciliation,
FULL-038 approved completion programme/writer, FULL-024 canonical quote lifecycle, FULL-019
settlement serialization and FULL-039 identity/SOS/Storage/read-policy/other sinks. No claim that
this audit, account erasure or mission is complete. D-67 / requirement §20.14 record this boundary.


### 20.15 Completion iteration19: retire unused identity-write routes (FULL-039)

Closed the unused users/{uid}/verification client-write override: all client writes are denied,
including identity reviewers; existing owner/canReadKyc reads stay unchanged. No production consumer
or SDK writer for this nested bucket was found. It is not a second KYC decision store, and closing
it does not migrate or erase historical records or implement an operator workflow.

Retired the unused Android workerId/Boolean submitGuarantorVerification overload to unconditional
false with no SDK/consent side effects; removed its private delete/recreate helper. The rules had
already denied those direct guarantor writes. Live repository calls the typed consentVersion
server-callable overload, whose body/payload/cancellation semantics remain byte-identical. No
fallback to the retired overload is allowed. Guarantor uploads/reads/server intake are unchanged.

4 new SOURCE tests: baseline2pass2fail ->4pass. Four separate source probes (reviewer write
restored, legacy fabricated success, legacy consent side effect, repository wired to retired
overload) each fail1 test, exact restored. Existing Kotlin verification invariant updated;2 new
real-rules cases cover anonymous/owner/stranger/legacy/all7 role admins, create/update/replace/
delete, surviving data, unchanged owner/reviewer read controls and rules-disabled SDK controls.
Real rules and Kotlin checks are WRITTEN NOT RUN locally without Java/JDK; source checks do not
prove rule evaluation, Kotlin runtime, operator compatibility or legal erasure.

TypeScript build2673/2673 backend=2227core+446callable PASS0fail/skip; core floor unchanged96.68/
90.46/96.48. Rules declarations/pins228total=215runnable+13Storage-gated (not an emulator-run claim).
FULL-039 remains IMPLEMENTING and overall NOT READY. Changes local/uncommitted on88d4cae; prior
merged PR236 CI does not validate them. No new endpoint/policy/fee/flag/provider call/push/deploy.

Remaining: real rules/Kotlin/operator acceptance, historical verification-data and erasure
inventory, authoritative guarantor receipt validation (existing Filed response defaults are not
certified here), remaining identity/SOS/Storage/read-policy sinks, FULL-038 approved training
writer/programme, FULL-024 canonical quote lifecycle and FULL-019 settlement serialization.
Actionable backlog remains; this is not a completed client-write audit or readiness upgrade.
D-68 / requirement §20.15 record this bounded retirement.


### 20.16 Completion iteration20: exact decimal collection evidence (FULL-056)

Fresh baseline: root /home/user/skills-exchange, branch arena/15535ed2-skills-exchange,
HEAD88d4caeb99dc36ff3d50a6819d5aaecfdc573259. Inherited ordinary index differs from HEAD:
195 MM/744 staged deletions/3 AD/502 untracked entries; no reset/stage/discard. Build and2673
backend tests plus248 CI-declared guards passed before edits. Existing prd.json (lower-case,
not a new PRD) already tracked50 requested workflows plus5 defects with acceptance/evidence fields.
Complete PRD/requirements read and dependency/decision inventory retained outside Git; no legacy
story rewritten. New confirmed defect FULL-056 brings mission to56 and total stories398. Root
current_story/last_updated/blocked_stories refreshed; historical completed list/objects preserved.

FULL-056: collection monetary evidence accepted tiny nonzero decimal fractions after Number
rounded them to whole UGX. Both parser and direct adapter decision now require zero-only decimal
fractions BEFORE conversion; then retain existing safe-integer/positive/amount/currency checks.
A fractional response cannot certify provider success or lock escrow. Invalid evidence stays
uncertain; later exact evidence can recover. Whole integers/zero-only suffixes retain compatibility.
No fee/rounding/status migration, money balance arithmetic, client payload, rules or flag changed.

4 new compiled-runtime regressions: expanded baseline35pass3fail ->38pass; covers parser/direct
adapter bypass, sub-ULP/safe-limit/long decimal fractions, invalid-no-effect, later exact recovery,
duplicate terminal verification and exact-format controls. Three compiled probes (parser only,
decision only,both) fail2/2/3 tests; exact restored. Fresh build2677/2677 backend=2231core+446callable,
0fail/skip, core90/80/90 floor unchanged96.68/90.46/96.48 PASS. Injected confirmation dependencies
are not Firestore isolation, provider or Android evidence. No real provider call/deploy/push/commit.

FULL-056 TESTING;56 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/10TESTING,0complete/
external. NOT READY, actionable backlog remains. D-69 authorizes independent exact-input boundary
hardening before FULL-001 is fully migrated, not premature dependent payment enablement. Approved
D-48 worker-deducted5%+5%, combined10% half-up/odd shilling maintenance and historical stamps
unchanged. FULL-007/013 need authorized real provider/verified refund adapter; FULL-018 approved
advance-offset policy; FULL-047 approved retention/legal policy. Missing JVM/Android SDK/emulator
artifacts/device and outbound host restrictions still block real integration. Unfinished canonical
models/provider externalId/job binding/reservations/settlement/quote/guarantor receipt and other
sinks are not solved by decimal validation. No inference that all safely implementable work is done.


### 20.17 Completion iteration21: exact provider job-reference evidence (FULL-057)

FULL-057 confirmed: successful collection evidence could omit the externalId sent at initiation;
the conditional comparison waived the job binding. New success now requires a usable stored job
reference and a nonblank provider externalId exactly equal to it (no normalization). Missing/
unusable provider reference stays UNKNOWN/recoverable; conflicting reference or malformed stored
job path requires NEEDS_RECONCILIATION. No collection retry or reservation release inferred.

The live stored-record mapper rejects non-string jobId values instead of String-coercing them.
One SOURCE mapper contract (helper file4pass1fail ->5pass) pins this seam; it is not assembled
callable/axios execution.

New success writes add providerExternalId and jobReferenceEvidenceVersion=1 in the existing atomic
success/escrow patch. Existing successEvidenceVersion=1 remains monetary evidence: historical
terminal semantics/records are unchanged, not silently upgraded or backfilled. Both polling and
callback pull-verification remain on the shared path; providerReferenceId comes from storage,
callback bodies are still locator hints only. No new endpoint, rules, client payload or fee/flag.

4 new compiled-runtime cases: expanded42-case baseline39pass3fail ->42pass. Seven existing
positive/stale/money/currency fixtures carry the actual initiation job reference; assertions exact.
4 new compiled orchestration+real commit/update helper cases with fake Firestore cover provenance/
escrow staging, missing/mismatch no-effect, stale binding and competing queries. Fake commits are
explicitly serialized: initial unsynchronized execution exposed this fake's known lack of commit
isolation, not real Firestore behavior. A missing payable-budget fixture was corrected, not a
production eligibility gate.2 real Firestore handler cases written/unrun for competing commits/
shared updateTime and missing-reference recovery. No provider call or real isolation proof.

Four compiled probes: allow missing reference/remove equality/remove stored binding/omit checked
provenance fail3/3/1/3 tests; exact restored. Additional SOURCE mapper probe fails1; exact restored. Build2686/2686 backend=2235core+451callable0fail/skip
and core90/80/90 floor96.68/90.49/96.48 PASS. Rules228total/215runnable/13Storage-gated unchanged;
handler declarations/pin278 (2 added, not locally executed). Prior CI does not verify this work.

FULL-057 TESTING;57 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/11TESTING,0complete/
external.399 total stories, all398 prior objects preserved. Canonical FULL-001 identity/history,
accepted quote/assignment and escrow/reservation/reconciliation/refund/payout/ledger work remain
open. Stronger confirmation may hold an actual provider response lacking externalId; only real
provider/operator compatibility can clear that gate, never fabricated fields. New provenance is
not cryptographic proof or a completed privileged-write audit. No rollout before real tests.
D-70 / requirement §20.17 record this independent trust-boundary hardening before full canonical
migration, not dependent payment enablement. Approved fee/rounding/retention/advance policies,
all prior Android/rules/retention/indexes and other backend runtime unchanged except the one jobId mapper expression. No commit/push/deploy
or provider call. Overall NOT READY; safely implementable backlog remains.


### 20.18 Completion iteration22: collection lookup identity (FULL-058)

FULL-058 — collection lookup identity (TESTING). Stored payer/provider identifiers now retain
raw-type rejection instead of String coercion. The shared polling/callback loader checks at most two
provider aliases and refuses duplicate aliases or a document-id/other-row alias collision. Unique
canonical IDs, unique aliases and same-row dual matches remain compatible. Lookup errors propagate;
no direct-ID fallback bypasses an unavailable ambiguity check. Nonterminal malformed/blank/padded
stored provider references enter NEEDS_RECONCILIATION through the existing revision-CAS update before
configuration, credentials or provider access; stale holds fail without overwrite. Evidence is not
rewritten, escrow is not funded and payment must not be retried. Terminal historical semantics remain
unchanged; this is not a history repair or certification.

Callers reviewed: getMoMoCollectionStatus and callback pull-verification share the loader; initiation,
reservation, confirmationSuccess/confirmationUpdate and Android transactionRef contract stay unchanged.
This bounded identity fix is independent of unfinished FULL-001 migration and does not enable payments.
An extra indexed equality lookup is now required even for direct IDs. No uniqueness constraint or
serializable alias-insertion protection is claimed: concurrent alias creation, historical duplicates,
canonical identity/history audit and operator remediation remain open.

Evidence: fresh baseline2686/2686; initial new combined regressions45pass6fail of51, then51pass;
seventh assembled-callable case7/7pass. Final build and2696/2696 backend=2238core+458callable pass,
0fail/skip.52/52 combined confirmation/assembled lookup cases pass. Four independently restored
compiled probes (payer coercion, duplicate acceptance, alias collision acceptance, malformed-reference
bypass) fail1/1/1/3 tests; exact compiled bytes restored, then rebuilt before final coverage.
Core96.68/90.50/96.48; entry52.31/67.13/57.26; whole79.48/85.89/86.63 (line/branch/function).
Two real Firestore assembled-handler cases written, syntax checked, NOT RUN; handler declarations/pin
280. No Java available; fakes do not establish Firestore isolation. No authorized provider, Android,
rules-emulator or deployed acceptance executed. Existing rules228total/215runnable/13Storage-gated
unchanged. Four new failure witnesses are local mutation evidence, not external verification.

400 PRD stories=342preserved+58mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/12TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All399 prior story objects retained. No flags, approved fee/rounding,
advance/retention policy, client payload, rules or index migration changed. No commit/push/deploy or
provider request. NOT READY — critical implementation or security gaps remain; independent backlog
continues. D-2026-11-24-71 and requirement§20.18 record the dependency deviation and release limits.

Final iteration22 checks:254/254 CI-declared simple guard commands PASS sequentially; Android lint-report checker excluded because no generated lint XML/JVM exists (not a pass). Five-document live coverage consistency PASS; secret scan PASS. An initial parallel guard run let two destructive secret-scan probes overlap; the synthetic config probe was removed by restoring the exact pre-iteration config bytes (baseline hash equals HEAD), then all254 guards rerun sequentially. No credential/config change retained.399 prior PRD story objects, every baseline file and ordinary index bytes preserved.14 existing paths changed plus the new assembled-callable test; no missing baseline files. Coverage first run overlapped mutation probes and was discarded; authoritative coverage rerun only after restoration and a clean rebuild.


### 20.19 Completion iteration23: authorized confirmation snapshot (FULL-059)

FULL-059 — preserve the authorized confirmation snapshot (TESTING). The assembled status callable
loaded and authorized one record, then the confirmation dependency resolved the public reference again.
A concurrent payer replacement or alias retarget could expose another record's terminal outcome or
attempt its verification without authorizing that second snapshot. This was a separate TOCTOU defect,
not a claim that client rules allow such privileged mutations.

The private confirmation-dependency factory now requires the entry point's server-loaded snapshot;
its loader returns only that snapshot for its canonical document ID, with no second reference lookup.
Polling and authenticated callback pull-verification both pass the selected snapshot. Caller-supplied
objects cannot enter this factory. Provider identity, revision and notification recipient/job now come
from the same selected record. Existing revision-CAS update and success/escrow commit helpers still
reject every stale mutation. Terminal results may reflect the authorized earlier snapshot, not a
freshness guarantee; no replacement payer or replacement alias is adopted. No core API, client payload,
terminal-history rule, financial policy/flag, provider request or index migration changed.

Four new assembled-callable regressions demonstrate ownership replacement, alias retarget to another
payer/document, stale malformed-reference hold, and deletion/interruption without payment recreation.
Red0pass4fail ->green4pass; independent compiled reload mutation fails all4, bytes restored. No provider
or network call. FakeFirestore exercises the real mapper, callable, confirmation orchestration and
revision-CAS update helper, but is not real Firestore commit-isolation evidence. Existing real-Firestore
confirmation concurrency/recovery handlers remain written/unrun; no new emulator execution claimed.

Final rebuild and2700/2700backend=2238core+462callable PASS0fail/skip, after mutation restoration.
Core96.68/90.50/96.48; entry52.36/67.17/57.26; whole79.49/85.91/86.63 (line/branch/function).
Entry15344of38602compiledlines39.7%; no coverage exclusions/floors weakened. An earlier full run
concurrent with the mutation was discarded; the authoritative full suite and coverage ran sequentially
after restoring/rebuilding. Runtime financial changes limited to the private dependency factory and its
two entry-point calls. Additional alias query from FULL-058 remains; global alias uniqueness/concurrent
alias insertion, canonical contracts/history, reservations/reconciliation/refunds/payouts/ledger and
independent marketplace/security/Android workflows remain open. No claim of completed FULL-001.

401 PRD stories=342preserved+59mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/13TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All400 prior story objects preserved. FULL-059 depends on FULL-001;
this independent authorization fix precedes canonical migration without enabling dependent workflows.
D-2026-11-24-72 / requirement§20.19. No Java/JVM/Android SDK/device/authorized provider acceptance;
FULL-007 actual provider evidence, FULL-013 verified refund adapter, FULL-018 approved advance offsets
and FULL-047 approved legal retention remain blockers. No commit/push/deploy requested or performed.
NOT READY — critical implementation or security gaps remain; safely implementable backlog continues.

Final iteration23 evidence:56/56 targeted confirmation/lookup/authorization cases and the five-document live coverage consistency check PASS.254/254 CI-declared simple guard command invocations pass after correcting a prose ambiguity in TASKS (command invocations are not script-module count); lint-report artifact gate excluded, not passed. Separate scope review:11 baseline paths changed since iteration22 plus the new assembled-callable test; no baseline files missing, all400 existing PRD story objects and ordinary Git index bytes preserved. Secret scanner and its synthetic probes were run sequentially; no config/probe change retained. No real provider, emulator or Android acceptance claimed.


### 20.20 Completion iteration24: stored collection state validation (FULL-060)

FULL-060 — unknown stored collection state is not payment evidence (TESTING). The live mapper
String-coerced status arrays such as [SUCCESSFUL] into a canonical success; with an existing version
marker/timestamp this could manufacture a successful terminal response. Unknown state strings also
fell through as automatic pending verification. This is a durable-data trust-boundary defect, not
proof that client rules allow malicious payment writes.

The mapper now accepts only string status. One shared private classifier recognizes PENDING, UNKNOWN,
SUCCESSFUL, FAILED and NEEDS_RECONCILIATION without coercion. Both direct decision and orchestration
return NEEDS_RECONCILIATION/action none for malformed or unrecognized state, before config/token/query.
The response uses reason invalid_stored_status and explicitly says not to retry payment. No status,
version, timestamp or financial history is rewritten; this is a read-only response, NOT a persisted
hold or operator repair. Known string normalization and historical terminal evidence semantics remain
unchanged. No provider amount/currency, eligibility, reservation, CAS, commit or notification policy
changed. Polling and authenticated callback share the protected core and server-selected snapshot.

Writers/callers reviewed: initiation/reservation persist PENDING; provider verification writes canonical
PENDING/UNKNOWN/SUCCESSFUL/FAILED/NEEDS_RECONCILIATION; reservation/update/success helpers and status/
callback entry points were inspected. Legacy SUCCESS/SETTLED/REFUNDED/CANCELLED on a collection are
not automatically mapped to payment outcomes. Explicit canonical/history/operator reconciliation
remains open under FULL-001; dependency deviation is safe fail-closed validation, not payment rollout.

Fresh baseline2700/2700; new combined regressions47pass4fail/51 ->51pass. Three runtime plus three
assembled-callable regressions cover malformed states, any provider answer, repeated read-only results,
owner denial, no credentials/writes/escrow and recognized terminal/nonterminal compatibility. Two
compiled mutation probes restore mapper coercion/remove both state guards and fail2/4 tests; exact
bytes restored then rebuilt before final suite. One real-Firestore assembled-handler case written and
syntax checked NOT RUN (no Java); no provider/network/Firestore isolation or Android acceptance claimed.

Final build2706/2706backend=2241core+465callable0fail/skip. Core coverage floor96.69/90.54/96.48;
entry52.39/67.33/57.26; whole79.51/85.97/86.64 (line/branch/function). Entry15344of38621compiledlines
39.7%; no floors/exclusions weakened. Handler declarations/pin281; SOS6 and runnable rules215 unchanged.
402 PRD stories=342preserved+60mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/14TESTING,
0COMPLETED/VERIFIED_EXTERNALLY. All401 prior story objects preserved. D-2026-11-24-73 / requirement§20.20.
No fee/rounding/advance/retention policy, flags, rules, client contract or indexes changed; no commit,
push, deployment or provider request. NOT READY — critical implementation or security gaps remain.
Safely implementable canonical financial/security/marketplace/Android backlog remains; provider evidence,
refund adapter, approved advance offset and legal retention blockers are not cleared by this slice.

Final iteration24 checks:254/254 sequential CI-declared simple guard command invocations and five-document live coverage consistency PASS. Android lint artifact gate excluded because no generated XML/JVM is available, not passed. Scope review:14 prior paths plus one new callable test; no baseline files missing; all401 prior PRD story objects and ordinary index preserved. Real provider/Firestore/Android/operator acceptance remains unverified.


### 20.21 Completion iteration25: stored collection currency type (FULL-061)

FULL-061 — preserve stored collection currency type (TESTING). The live mapper String-coerced a
stored singleton UGX array into valid currency. A matching stubbed provider success then wrote
successEvidenceVersion=1/jobReferenceEvidenceVersion=1 even though the atomic escrow helper correctly
refused the malformed raw payment currency. Provider success and monetary-evidence certification
could therefore disagree across real wiring. This is not a finding that client rules allow writes.

The mapper now accepts only string currency; the existing strict decision rejects malformed stored
amount/currency into revision-CAS NEEDS_RECONCILIATION without writing success evidence or locking
escrow. Original stored currency remains unchanged. Existing valid UGX, uncertainty/UNKNOWN recovery,
terminal-history semantics, and strict commit validation remain unchanged; no history migration.
This one-expression live-boundary fix is independent fail-closed work before FULL-001 completion.
Initiation/reservation, HTTP parser, confirmation orchestration, CAS update, atomic success/escrow,
notification and Android status contracts were reviewed; no client/rule/policy/flag/index change.

Three assembled-callable regressions run the real mapper, token/status HTTP adapter, parser, shared
confirmation core and update/success commit helpers. Firestore, axios I/O and FCM are substituted;
no authorized provider or emulator acceptance. Corrected fixture red1pass2fail ->green3pass. Initial
red0pass3fail included a fixture defect: FakeFirestore retained a serverTimestamp sentinel, so replay
could not recognize the persisted timestamp. The fixture now resolves that transform to an actual SDK
Timestamp at the substituted transaction write boundary, retaining the escrowLocked replay assertion.
Initial positive setup also reached the FCM credential resolver and failed; FCM transport is now
explicitly stubbed, alongside token/status HTTP. No actual provider request or external acceptance
claimed. No production code was changed to accommodate these fixture problems.

Cases: coercible currency cannot write either evidence version, externalId provenance or escrow;
exact currency commits once and replay neither queries provider nor rewrites payment; missing provider
amount stays UNKNOWN, then complete provider evidence reconciles malformed stored currency without
certification. Independent compiled mutation restores String coercion and fails2; exact bytes restored,
then rebuilt before final full verification. Fake transaction tests do not prove real commit isolation.

Final build2709/2709backend=2241core+468callable0fail/skip; core96.69/90.54/96.48;
entry52.82/67.33/58.49; whole79.68/85.95/86.89 (line/branch/function). Entry15344of38621lines39.7%.
Handler281/SOS6/rules215 pins unchanged and not locally executed.403 PRD stories=342preserved+61mission:
37NOT_STARTED/4BLOCKED/5IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. All402 prior story objects
preserved. D-2026-11-24-74 / requirement§20.21. No payment flag, fee/rounding/advance/retention policy,
commit/push/deployment or real provider request. NOT READY — critical implementation or security gaps
remain. Canonical financial/readers/history, alias uniqueness/races, reconciliation/refunds/payouts/
ledger and independent marketplace/security/Android work remain; provider evidence, verified refund
adapter, approved advance offsets and legal retention remain explicit release blockers.

Final iteration25 / this-continuation evidence:2709/2709 full backend,468/468 separate callable subset,65/65 targeted confirmation/lookup/authorization/state/currency cases and unchanged core floor PASS.254/254 sequential CI-declared simple guard command invocations, five-document live coverage consistency,125-module isolated compiler parity and slice whitespace checks PASS. Android lint artifact gate excluded (no generated XML/JVM), not passed. Final stored-state and currency fixtures explicitly stub FCM transport; full suite and coverage rerun after this fixture correction. Scope since iteration23 baseline:14 existing paths plus2new callable tests; no baseline files missing, all401 pre-continuation story objects and ordinary Git index bytes preserved. No config/probe/index/policy/flag/client/rules change retained. Both new stories TESTING; no readiness upgrade.

Next safe work: continue FULL-001/FULL-003/FULL-039 connected canonical financial/immutable-binding and privileged-write audit, including global collection-reference uniqueness and concurrent alias insertion (FULL-058 does not enforce it). Inspect reservation/create/status/reconciliation callers before introducing any alias registry or history migration; add failing concurrency/recovery tests first. Continue independent marketplace/chat/data-rights/Android work rather than treating provider/legal/advance blockers as blanket permission to stop. Real Firestore isolation/handlers/rules and Android instrumentation still require JVM/SDK/artifacts; actual provider/operator acceptance requires an authorized environment. No additional deployment/financial enablement authorization inferred.


### 20.22 PR #237 emulator verification corrections

## 2026-11-24 — PR #237 emulator-check corrections (rerun pending)

User authorized fixing failing checks and then merging PR #237 once green; no deployment/payment enablement is authorized. Published commit8224064 ran on CI pull_request49728001917 (merge test8d7e6e5): handlers279pass2fail/281 and runnable rules214pass1fail/215 (13 Storage cases gated). Push49727953838 failed the same two jobs. Android compile/unit and R8 release jobs, backend, auth/SOS, supply-chain, documentation and secret checks passed; this is actual CI evidence for those jobs, not provider/device acceptance.

FULL-046 root cause: every successful retention category explicitly included error:undefined. The actual Firestore SDK rejects that nested array member synchronously at add(), before the promise catch. Initialize a typed category object without error; catch still adds a scrubbed error string for failed categories. Do not enable ignoreUndefinedProperties or serialize away undefined globally. Existing14 assembled retention tests now validate report writes with the installed SDK document validator; red0pass14fail ->green14pass, including interrupted/checkpoint-error evidence. The successful-category assertion requires error to be absent. No retention window, dispute hold, cursor, audit/delete ordering or rules change.

FULL-039 test correction: nested verification read test incorrectly denied adminRoles:[] even though server/rules deliberately treat it as the legacy all-role admin shape. Assert that read succeeds, keep absent-claim legacy and scoped-reviewer controls, retain every SDK mutation denial, and add malformed/non-list/unknown-role read denials. No firestore.rules change or broader permissions. This corrects a contradictory expectation rather than removing security coverage. Rules syntax checked locally; no JVM means real emulator rerun remains a CI gate before merge.

No new story/status/count claim:403existing stories, FULL-046/FULL-039 stay IMPLEMENTING; all61 mission stories remain incomplete, no external provider verification. Missing75preexisting generated coverage artifacts remain untouched/unstaged. Production readiness remains NOT READY; merging this bounded PR is not production acceptance.

### 20.23 Completion iteration26: reservation reference collision checks (FULL-003)

FULL-003 collection reservation is now IMPLEMENTING, not complete. Prior lookup hardening refused
ambiguous collection references, but the reservation writer checked only prior collections for the
same job. Legacy/imported rows can use arbitrary document IDs/provider aliases; a new reservation
could collide with another job's reference, creating records the shared status loader must refuse.
Normal UUID-derived new IDs already protect against same-UUID create collisions; this slice addresses
legacy/cross-namespace collisions rather than claiming UUID collisions are common.

Before database access, reject malformed/blank/padded/nested server-minted IDs. After existing job,
price/ownership/pinned-field and duplicate-job gates, read both candidate document IDs and one bounded
providerReferenceId-in-two-identifiers query in the same reservation transaction, before any writes.
Reject collisions with generic invalid_job_state/reconciliation, no other-payer reference disclosed,
no payment/job mutation and no RequestToPay. Same-row dual identifiers remain supported. All original
reservation/uncertain-outcome blockers and fee/payer/job-validation logic remain intact. Existing token
acquisition can precede collision discovery; no new collection request is submitted. Query outages
propagate, never bypass checks. No automatic UUID regeneration, history repair, alias registry, new
collection/rules/index, credential/flag/policy change or dependent payment enablement.

Fresh2709baseline. Six compiled helper/orchestration regressions red0pass6fail ->green6pass; existing8
reservation cases plus new6=14pass. Cases cover both reference namespaces, foreign-history preservation,
malformed minted inputs, valid/same-row IDs, duplicate replay, RequestToPay suppression, lookup outage
and explicitly serialized competing fake reservations. No assembled-callable or real-provider claim.
Alias/document-check compiled mutations fail3/1 respectively; exact restored and rebuilt before full
suite. One actual Firestore transaction contention case written/syntax checked NOT RUN locally (no
Java). Different canonical IDs deliberately test query contention rather than merely create on the
same doc; real isolation/phantom-read correctness remains an explicit acceptance gate. The fake does
not provide commit isolation, so its concurrency test serializes complete transactions explicitly.

Final build2715/2715backend=2241core+474callable0fail/skip. Core96.66/90.51/96.48;
entry52.82/67.33/58.49; whole79.67/85.96/86.90 (line/branch/function). Entry15344of38643lines39.7%.
Handler declarations/pin282 (newcase unrun); SOS6/runnable rules215 unchanged.403stories=342historical+
61mission:36NOT_STARTED/4BLOCKED/6IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. FULL-001 remains
unfinished; this independent fail-closed reservation boundary may precede canonical migration but does
not fulfill dependencies or authorize collections/payouts. D-2026-11-24-76 / requirement§20.23.

PR237 is actually merged as cdcf442, after all21checks passed on2c4ee89: pushCI49730064156,
pull_requestCI49730072374, Androidpush49730064047 and AndroidPR49730072362. This supplies real CI
handler/rules and Android build/unit/R8 evidence for the prior implementation, NOT this uncommitted
slice, device acceptance, actual provider evidence or full-system readiness. Previous pending-rerun
entries are historical and superseded by these run IDs. No new merge/deploy/publication authorization
inferred. No commit/push/deployment/provider request this iteration. NOT READY — critical implementation
or security gaps remain; canonical/history/privileged-write audit and independent backlog remain open.

Final iteration26 evidence:2715/2715 full backend,474/474 separate callable subset,14/14 targeted reservation tests,253/253 sequential CI-declared simple guard command invocations, five-document coverage consistency,125-module isolated compiler parity, secret scan and scoped whitespace checks PASS. Current guard extraction excludes the Android lint-report artifact gate, which is not run locally without generated XML/JVM.403story IDs and342historical story objects retained;400of403 prior story objects unchanged, only FULL-003 implementation and FULL-039/FULL-046 prior CI evidence extended.11 existing paths plus2new tests changed; no baseline file missing, ordinary index bytes unchanged;75preexisting missing coverage artifacts untouched/unstaged.

Next work: execute the new actual Firestore contention case before claiming reservation uniqueness for concurrent query inserts; audit every privileged collection writer/importer and immutable reference updates under FULL-001/FULL-039. Normal initiation's UUID-derived platform ID already serializes same-reference new writers, but arbitrary historical/import writes and later alias retargeting are not constrained by this helper. Continue canonical entitlement/quote/assignment, uncertain reservation recovery and independent marketplace/chat/data-rights/Android work. No second provider request or reservation expiry/clear may be inferred from an unknown outcome. Do not reopen or claim another merge from fulfilled PR237 authorization. Production readiness remains NOT READY.

### 20.24 Completion iteration27: acknowledged chat send (FULL-029)

FULL-029 is IMPLEMENTING, not complete. Inspection confirmed the live repository inserted a Room
message before calling a Firestore adapter that swallowed failures; the ViewModel ignored the result
and ChatDrawer immediately erased the draft. Quotes remain Room-only: investigation did not repair
FULL-021–024 or make them eligible/complete. This independent no-dependency chat slice proceeds while
canonical entitlement/provider/legal blockers remain open, without loosening rules or financial gates.

The connected send path now awaits a Boolean acknowledgement end to end. No pre-ack Room human-message
insert. A repository-lifetime coordinator retains immutable uid/job/text/message-ID/timestamp intents
on refusal, exception, timeout or cancellation; concurrent callers share a flight. Acknowledged sends
retire the intent, so a deliberately recomposed identical sentence can be a new message. The adapter
checks the current Firebase identity, uses a Firestore read-before-create transaction at the stable ID,
and acknowledges an existing row only when all four wire fields match. Conflicts are not overwritten;
no append-only update fallback. Sender perspective remains derived at read time, phone masking remains,
and errors log only the exception class, not message text, customer IDs or full exceptions. A 20-second
wait bounds the composer, but a timeout is UNCONFIRMED, never proof that nothing committed.

ChatDrawer awaits the outcome, disables input/send/quick actions during submission, shows a progress
indicator, clears only the acknowledged unchanged draft, and keeps failed drafts with an explicit
unconfirmed/retry message. Quick actions cannot overwrite an existing draft. The host captures the
conversation job instead of reading a mutable selected job when the callback eventually runs.

Verification: installed throwaway JRE via PyPI and Kotlin2.2.10 compiler/coroutines via npm outside the
repository. Production coordinator compiles; all9 shared executable pure Kotlin scenarios pass: invalid
identity/draft, stable uncertain retry/new acknowledged intent, exception, cancellation, timeout,
concurrent single-flight, account switch, job/draft isolation and cancelled waiter. Nine JUnit wrappers
are written, NOT run as JUnit locally. Six existing/extended source-contract methods compiled/executed
with minimal JUnit declarations; this is not a real JUnit, Android, Compose or Firebase SDK build.
Independent mutations forgetting uncertain IDs and trusting changed accounts each fail the actual
scenario runner. Production source was not mutated. Full backend2715/2715pass,0fail/skip (unchanged
2241core+474callable). Existing real-rules payload test expanded with missing-document transactional
create, read-only replay, conflicting terms, concurrent same-ID requests and stranger/forged-author
controls; syntax checked, NOT RUN locally. Rules declarations/pins remain215executable+13gated Storage;
no assertions removed, no rule grants changed. Prior PR237 CI does not verify this new Android slice.

Limitations: coordinator intent storage is in memory for the repository lifetime, NOT a durable outbox.
Compose saved draft state does not promise persistence through dismissal/logout/process death; a fresh
repository cannot guarantee retry deduplication across restarts. The capped200-message listener and
suppressed listener errors still require real pagination/error UI. Transaction/read-rule compatibility,
Firebase/Compose typing, cancellation after commit, phone masking, device lifecycle and cross-device
acceptance need actual emulator/Android CI and authorized device checks. A JRE is now locally available
under /tmp/chat-jre, but Android SDK/Gradle dependencies and emulator binaries are not available from
the allowed download hosts; no toolchain or emulator execution success is inferred. No deployment,
provider request, new payment enablement, commit or push. NOT READY; none of the six production-risk
areas is claimed fully fixed.

Next: execute the expanded Firestore transaction assertions and Android compile/unit/lint/R8 gates;
finish durable user/account-bound chat outbox/draft recovery, cursor-based history and error reporting.
Then continue server-authoritative quote submission/decision/assignment/readback with stale-term and
financial-evidence gates; recovery, older-client rollout and privacy export/deletion remain unfinished.
External FULL-007provider/FULL-013refund contract/FULL-018advance-offset/FULL-047legal approval blockers
remain explicit; do not invent policy, credentials or success evidence to bypass them.

Final iteration27 verification:253/253 sequential existing guard invocations PASS after correcting
three genuine guard failures: add Swahili error copy (not a translation exemption), update the live
Android-source count121->123 and audit row12 to965 stringResource/974 string-resource declarations.
No guard baseline/assertion was relaxed. Final9pure Kotlin scenarios and6source-contract checks pass;
backend2715pass0fail/skip. Two load-bearing mutations fail. New transaction assertions remain unrun,
and no new Android build/CI success is claimed.403stories remain342historical+61mission with
35NOT_STARTED/4BLOCKED/7IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. Current FULL-029 is partial.

### 20.25 Completion iteration28: durable chat retry identity and cursor history (FULL-029)

FULL-029 remains IMPLEMENTING, not complete. The live chat now has explicit server-only older-history
pagination: last200 live messages,100 older rows per user request plus one lookahead, ordered by numeric
timestamp and document name. A full timestamp/document-reference value cursor avoids equal-millisecond
skips and survives cursor-document retention. Failed/offline/unauthorized queries are errors, never
fabricated EOF. A shared mapper preserves uid-derived authorship/perspective for live and older pages;
malformed/missing timestamps now produce an error rather than invented current-time evidence. Numeric
millisecond timestamps are the existing wire contract; unsupported historical formats need review.

The conversation/viewer-keyed panel merges/deduplicates loaded pages and live-tail displacement in
server numeric-time/UTF-8-document-name order, including late/backdated messages. Older pages remain
reportable using their actual selected author. The listener surfaces cached/pending-write metadata,
terminates on real read failures, and removes its registration. ViewModel turns failure into explicit
UI state, not a silent empty thread; refresh retry and older-page retry remain separate. A remembered,
viewer/job/attempt-keyed flow avoids resubscribing on every draft recomposition, and keying the WHOLE
collector by viewer prevents a previous account's last collected value entering a new account's panel.
Loaded history is transient, user-paged memory, not an immutable or snapshot-consistent archive.

Retry identity is now disk-backed in production: RoomChatIntentStore atomically persists/reuses exact
account/job/text intents in existing pending_actions before transport. AWAITING_ACK rows are deliberately
NOT PENDING/FAILED: no automatic queue replay, retry cap, false sync count or dead-letter discard.
Exact acknowledged intent removal cannot erase a replacement. Persistence failure prevents transport;
cleanup failure remains unconfirmed/retryable with the same ID. No Room schema, rules or indexes changed.
Logout closes Firebase authentication after token/push cleanup but BEFORE local erasure; the coordinator
serializes restoration/cache purge and invalidates older-session flights, including same-UID re-login.
Private intent text remains covered by the existing logout/deletion cache purge, not retained forever.

Verification: production pure Kotlin send/store-port/history logic compiles;21 executable shared pure
scenarios pass (prior9send+5persistence/session+7history). JUnit wrappers and3real Room regressions are
written; the Room adapter/Android JUnit/Compose/Firebase SDK were NOT compiled/executed locally.10
source-contract methods compile/execute with minimal JUnit declarations, NOT a real JUnit run. Three
independent mutated copies (ignore persisted identity, drop loaded history, remove timestamp ordering)
fail the actual scenario runner; production files not mutated. Backend build and2715tests pass,0fail/
skip. Existing real rules read test expanded with205equal-time fixtures, bounded200live query, exact
older-page boundary/no duplicates, cursor deletion and worker/stranger controls; syntax checked NOT RUN
locally. Existing send/rules checks remain intact; declaration/pins215executable+13gated Storage unchanged.
No new CI/deployed-provider/device evidence is inferred from older PR237 runs.

Remaining: actual Room/Android/Firestore/Compose/runtime lifecycle acceptance and offline reconnect/load
behavior; visible restoration/management of unconfirmed drafts (exact-text retry is durable, not an
automatic background outbox); deduplication after logout/cache purge is NOT promised. A crash after
confirmed intent cleanup but before UI draft acknowledgement has no durable UI receipt yet. Unsupported
legacy timestamps, history changes during paging and real query/index behavior remain explicit gates.
No payment flags, financial arithmetic, credentials or server authority were weakened. Quotes remain
Room-only in important production paths; payments/reconciliation, older-client rollout and privacy work
remain unfinished. FULL-007/FULL-013 provider contracts, FULL-018 advance-offset and FULL-047 retention
approval are external blockers, not permission to invent evidence or policy. No commit/push/deployment.
NOT READY. All403storyIDs and342historical objects preserved; no story promoted complete.

Final iteration28 evidence:253/253 sequential documentation-job guard invocations PASS, plus secret
scan, resource XML parsing and expanded rules-test syntax checks PASS. The first guard run252/253
correctly found the replaced ViewModel read method had no caller; removed that retired wrapper rather
than hiding it in an unreachable allowlist. Derived UI metrics now125Android test-source files,
969stringResource sites/980resource declarations/152composables; no baseline/assertion relaxed.
21pure Kotlin scenarios and10source-contract methods pass;3copied-source mutations are rejected.
Three actual Room regressions and the expanded Firestore paging assertions remain WRITTEN NOT RUN.
Backend build2715/2715pass0fail/skip. All403IDs preserved; only FULL-029 story object changed this turn;
342historical story objects unchanged. Of1154baseline files,1126remain byte-identical and28existing
files intentionally changed; the3preexisting tracked deletions are unchanged. Cumulative git diff
--check is NOT clean: five preexisting whitespace findings in AfricaTalkingService.kt:41,
MainScreen.kt:67, docs/DOCUMENT_MAP.md:38, functions/src/pricing.ts:336 and
verification/reports/VERIFICATION_04.md:1161 are recorded, not hidden or attributed to this slice.
No new Android/Room/Firestore execution or production acceptance claim. NOT READY.

## 2026-11-24 — PR #238 CI follow-up (FULL-029 IMPLEMENTING; NOT READY)

Retrieved the actual failing emulator assertions from the CI diagnostic branches (CI run
49752926338 handlers; 49752867779 rules). Rules: 214 pass, 1 fail, 13 skipped; the paging
query rejected a DocumentReference value bound before reaching rule evaluation. Android's
Query.boundFromFields also requires a String for a document-ID value cursor. Production Android
and the rules fixture now pass the plain document ID alongside timestamp, preserving the full
stable value cursor. Added a real Android SDK query-construction regression (no network request);
updated the existing source contract. The rules case retains its equal-time, deleted-cursor,
exact-results and authorization assertions. No security rules changed.

Handlers: 281 pass, 1 fail. The rollback fixture's preexisting canonical collision is now correctly
rejected before create, so assert.rejects no longer exercises commit failure. Retained collision,
non-disclosure and foreign-row checks; then route the fresh-ID staged create to the existing row
through a transaction wrapper, leaving reads and both staged writes on real Firestore. Assert
ALREADY_EXISTS, both writes reached, exact unchanged job/foreign row, no new payment or marker.
No production financial code or enablement changed; test counts/pins unchanged.

Local checks: TypeScript build and backend 2715/2715 pass, 0 fail/skip. Actual installed Web SDK
query construction rejects the old reference bound and accepts timestamp/plain-ID (no remote
query). JavaScript syntax checks and changed-file whitespace pass. New Android regression and
modified emulator cases await CI execution; these fixes are not a green-CI or readiness claim.
Previous Android compile/unit/lint and R8 jobs passed on e848a67. No merge or deployment.

## 2026-11-24 — iteration29: bounded governed exports and explicit receipt acknowledgement

User requested fixes for all six risks. This is an independent privacy/export safety slice, not
completion of that request or of FULL-029/FULL-042 dependencies. FULL-042/FULL-043 are IMPLEMENTING;
all403story IDs and342historical story objects retained. NOT READY; no financial gate enablement,
provider contact, rule expansion, retention-period change, merge or deployment.

Connected exportMyData now exhausts listed queries in100-row document-name cursor pages. Includes
modern payouts and legacy payouts, own collections/quotes, refunds from SERVER-discovered owned
jobs and participant nested chat. Projections omit provider payloads/phones; third-party guarantor
sanitisers retained. At5000rows/256queries/4MiB the entire synchronous export fails explicitly,
never returns a capped prefix; final response size is checked before writes. Manifest identifies
coverage as LISTED_QUERIES_ONLY, requiresOperatorReview=true, snapshotConsistent=false and names
omitted record types. Full inventory/async large exports remain unfinished, not papered over.

Preparation is no longer delivery. Transaction rechecks current verification and parent-job roles,
writes only content-bound receipt metadata plus mandatory admin audit, leaves VERIFIED. Identical
lost-response retry reuses receipt/time read-only; changed content produces a newly audited receipt.
Owner getMyDataAccessRequest action ACKNOWLEDGE_EXPORT with exact deliveryRef marks DELIVERED;
foreign/stale/cancelled/refused receipts fail, identical acknowledgement retries are read-only.
Cancellation/operator verify/refuse and same-day duplicate creation now transact on the request;
duplicates preserve decisions/deadlines. No copied export blob stored or new retention obligation.
Android typed registry/request adapter supports explicit acknowledgement but does not auto-ack or
restore the retired self-service export UI. An acknowledgement is not proof of saved/read contents
or legal fulfilment of the manifest's omitted categories.

Executed locally: build;2741/2741backend=2251core+490callable,0fail/skip;26new cases including missing
pages, role/cancellation races, limits, malformed projections, unchanged/concurrent retry, stale and
foreign receipts, and injected mandatory-audit commit failures with rollback/recovery. Reviewed the
two new transactional audit sites and increased audit-site gate27->29. Core96.68/90.65/96.45;
entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Existing real-handler case expanded
with205messages/current+foreign payouts/refund and receipt controls; syntax checked, CI pending.
Android source changed; compile/runtime acceptance pending. Previous a36494f PR238 CI21/21 green
covered prior chat/reservation changes, not these new edits. Existing75missing generated coverage
artifacts remain excluded from publication. No tests, count pins or assertions removed/weakened.

Six-risk status: (1) live funding/outbound/refund evidence+contracts still externally gated; (2)
server-authoritative quote submission/acceptance/assignment/readback remains unfinished, next major
implementation; (3) uncertain payment/provider reconciliation still unfinished, no second charge;
(4) mixed-APK/offline replay acceptance unfinished, restrictive rules kept; (5) chat acknowledgement,
durable exact-retry identity and cursor-history code have prior green CI, device/draft-recovery gaps
remain; (6) silent export caps/current finance/chat omissions and premature DELIVERED addressed in
this slice, but full inventory/deletion/retention approvals and delivery workflow acceptance remain.
Next: run changed real-emulator/Android CI, then continue quote authority and remaining privacy
inventory/deletion work. Do not label all six risks fixed or production ready.

## 2026-11-24 — iteration30: connected authoritative labour quotes (validation in progress)

User repeated the six-risk fix request. FULL-021/022/023/024 are now IMPLEMENTING, not complete;
dependencies remain unfinished. All403story IDs and342historical story objects retained. Current
new-story counts:29NOT_STARTED/4BLOCKED/13IMPLEMENTING/15TESTING,0complete/external. Overall NOT READY.
PR239 was merged by someone else after final-head CI49795600994 and Android49795600911 passed;
remaining push Android49795592633 also passed. That is export-head evidence, not this quote slice.

New submitQuote/respondToQuote/getQuoteState callables: derive worker identity and stored name;
exact decimal rate*hours must produce whole UGX and safe minor units; labour-only with explicit UI
copy (no materials guessing/rounding). Hash-derived proposal ID survives retries/devices. Transaction
rechecks current age/activation/KYC, moderation, expiry, mutual blocks, trade licence and NEW_WORK
pause. Parent serialization and pending lookup prevent competing proposals/assignments. Acceptance
compares every displayed term, checks historic collection/payout/refund/dispute/material-advance/
escrow-ledger and agreement evidence, and refuses existing pricing/materials conflicts. Quote decision,
worker Auth UID and approved fee snapshot commit together. QUOTE_ACCEPTED means WORKER_SELECTED,
escrow stays QUOTE_PENDING: no invented funding, provider call, payment flag or fee-policy change.
Exact decision retries are read-only and verify the original committed pricing receipt.

Android public production mutations now call the server and validate receipts; legacy internal Room
helpers remain isolated for compatibility tests, not called by the public path. No optimistic Room
quote/assignment mutation or local notification masquerades as remote delivery. Foreground shared
reads poll every15seconds while collected, scoped to current Auth UID. Comparison only enables
accept/reject after confirmed open-job readback, shows read/decision uncertainty and prevents duplicate
taps. Read-only job overlays provide server price/assignment, including jobs not in this device's Room;
no catalog-ID=Auth-UID assumption, synthetic PIN, phone or precise-location projection. Invalid rows
or >200quotes/jobs per view or >2MiB payload fail the read explicitly, not capped-success. This is not
full lifecycle hydration, durable offline availability or realtime push notification delivery.

Local evidence: TypeScript build;2758backend regression pass (2255core+503callable),0fail/skip before
final hardening;17focused final-source quote cases pass. Six new Android decoder tests and two real
Firestore handler tests written; existing rules create/update denials extended for new authority fields.
Fake transaction commits now serialize version-check+apply, fixing a harness race that previously
allowed two concurrent winners; full regression passed with this correction. Android compile attempted
and blocked by absent JDK/JAVA_HOME. Coverage/docs checks and changed-head CI pending; do not claim
Android/emulator/device execution until actual evidence exists. Same75preexisting generated coverage
deletions remain excluded. No merge/deploy or secret/retention/financial enablement.

Remaining six-risk gates: real collections/outbound/refund provider contracts and evidence; uncertain
provider reconciliation and no-second-charge controls; full quote/materials/legacy/lifecycle hydration
and device/offline/mixed-APK tests; chat device/draft recovery; full privacy inventory, deletion and legal
retention approval. Next: finish quote validation, correct any CI failures, then continue these safe
implementation slices without declaring all six fixed.


## FULL-044 continuation — customer refund deletion eligibility

Refund requester identity may be an operator, not the customer. Before destructive deletion, derive
customer jobs from server-owned postedByUid, not the Android offline/capped job list. Ordered50-job
snapshot-cursor pages, up to200jobs;10jobs checked concurrently. Probe refunds by jobId and the
per-job refund_reservation_locks document. Any row/status or orphaned lock requires review while
refund outcomes and internal escrow settlement cannot be authoritatively cleared. Keep the direct
requestedBy subject guard for legacy records, without a status exclusion that hides malformed rows.
A failed page/query/lock read or inventory overflow must block before any purge. An exact full last
page is not EOF. A technical limit/outage must not be described as proof of a refund or success.

Regression acceptance: operator/actor-only and missing-status refunds; reserved/unknown/failed/
successful-looking labels; lock without refund; refund after100customer jobs despite empty client
job list; exact200clear versus201blocked; missing/unrelated customer records; deleted cursor with
later refund/lock; async probe failures; concurrent blocked deletion; stale/unauthenticated request
before financial reads. Preserve all account/job/message/payment evidence on every refusal. Add a
real-Firestore assembled-handler regression; do not substitute fake isolation for emulator evidence.

This is independent harm reduction, not completion of FULL-019/FULL-039 dependencies, FULL-044,
FULL-045 or all six risks. Remaining collection/escrow and worker/split-settlement inventory,
investigations/aliases, missing-parent historical subjects, concurrent-write/deletion fencing,
reconciliation clearance and resumable erasure need implementation. Do not change legal periods,
remove financial records/locks as a bypass, enable payment paths or claim provider/production proof.


## FULL-044 continuation — job lifecycle deletion eligibility

A known-active status list cannot define deletion eligibility: current Android emits REQUESTED,
QUOTED and ACCEPTED_FUNDED, and the quote server writes QUOTE_ACCEPTED. Inspect all canonical
postedByUid/assignedProviderUid participation rows and require an exact recognized terminal string
for the lifecycle-only check. Keep the terminal vocabulary shared; no unknown/missing/malformed/
future state or coerced display value may silently clear deletion. Terminal lifecycle status does
not settle finance/refund/dispute/investigation obligations. Financial and legal gates stay unchanged.

Use50-row document-name/snapshot-cursor pages, maximum200rows per role for synchronous eligibility.
A full last page is not EOF; deleted cursor records retain their bounds. Read failures and oversized
inventories require review before any purge; never return a successful scanned prefix. Generic
review copy must not assert a real active job solely from a technical failure. Actual erasure scope
still needs FULL-045; these budgets are not permission to skip data, extend retention or miss a deadline.

Regression acceptance: both canonical participants; current Android enum and emitted Firestore
vocabulary; active/missing/malformed/future states; terminal/unrelated controls; active tail after100
terminal jobs; exact200/201overflow per role; first/later-page outages; deleted cursor; concurrent
refusals and auth-before-discovery. Preserve account/job/chat evidence on refusal. Real Firestore
handler regression required. Historical/former assignments and a deletion/write fence remain open.


## FULL-044 continuation — investigation deletion eligibility

Supply ACTIVE_INVESTIGATION from connected persisted records before any erasure, rather than leaving
it only in pure policy. Inspect reports by authenticated subjectUid and reportedBy in50-row ordered
snapshot-cursor pages,200per role. Only exact ACTIONED/DISMISSED clears this moderation predicate;
unknown/malformed/missing states need review. Wallet reconciliation cases use exact WALLET type and
subjectId==uid, not an unrelated payment ID or case author. No implemented closure workflow means
terminal-looking manually assigned case labels do not authorize clearance. No financial mutation.

Require no writes before blocked response; preserve identity/job/chat/report/case evidence. Test both
roles/statuses, terminal/foreign controls,101st-row tail,exact200/201overflow,EOF probes,first/later/
async read failures,deleted cursors,concurrent refusals and auth-before-read. Failed/budget-limited
eligibility is review, not proof a live investigation exists. Add real-Firestore handler coverage.

Not full coverage of financial-subject cases, legal/safety holds or former/historical participants.
No atomic deletion/write fence, assisted clearance, completed erasure or approved retention policy.
Rights deadlines still apply; never delete evidence/force decisions/retain indefinitely as a bypass.


## FULL-044 continuation — payer-bound collection and immutable wallet evidence

Before any account erasure, add bounded equality-only existence probes for
`momo_transactions.clientUid == authenticated uid` and `wallet_entries.uid == authenticated uid`.
Any matching row requires `PENDING_PAYMENT` review regardless of status; the collection probe must
still catch a directly bound record if its parent job is absent, and the ledger probe must still catch
entries if the wallet aggregate is absent. An unavailable probe blocks before purge. Keep all records
unchanged: no balance adjustment, collection/payout/refund mutation, quarantine release, or cashout
enablement. Missing wallet alone and unrelated UID rows remain controls.

This closes only direct binding gaps. Historical collection/escrow rows without `clientUid`, worker/
split obligations without a covered UID binding, missing-parent refunds without direct attribution,
concurrent inserts/reassignment, authoritative reconciliation/clearance and the deletion/write fence
remain open. This is not a retention period, full inventory, erasure workflow or R04 approval; track
rights deadlines and do not retain indefinitely as a bypass.

Regression acceptance: compiled callable/fake-Firestore tests cover all direct payment bindings,
ambiguous statuses, unavailable reads and no writes; specifically prove a payer collection with a
deleted parent and wallet-entry evidence with a missing aggregate each blocks. A real Firestore
assembled-handler test must preserve the orphan collection, ledger and account evidence and write no
delete audit. No provider call or financial enablement.


## Incapacity transaction contention — bounded pre-write query recovery

Repeated real emulator failures in same/different-party incapacity filing must not be hidden by
reruns or weakened assertions. Restart the whole transaction at most3times ONLY when its duplicate
query read returns numeric gRPC3 with exact Transaction is invalid or closed message. Re-read job
participation/reportability and duplicate history, preserve report ID, and commit report/freeze/audit
atomically once. No commit-stage,timeout,arbitrary/application error or money call may be retried by
this recovery. Exhaustion surfaces the original failure; retries must not manufacture success.
Keep existing same/different-party race tests unchanged and inject the query-read error in a real
Firestore transaction regression. No financial execution or broader lifecycle-readiness claim.


## 2026-11-24 — REM-125 finite worker unavailability (IN_PROGRESS)

The four REM-125 acceptance criteria remain unchanged. The story is IN_PROGRESS, not DONE; no deployment,
service activation, or worker eligibility change is authorized by this repository work.

**Source trace (code inspection):** `setWorkerTemporaryUnavailability` accepts a positive safe-integer
duration capped at seven days, derives `unavailableUntil` from server time inside a Firestore transaction,
retains the worker's explicit `isAvailable` consent, and deletes stored location fields. The server-owned
pause marker is checked by discovery eligibility before scoring, by the current acceptance/contact gates,
and by the location-publish transaction. A successful post-expiry location publish clears the pause
marker; because the pause erased the prior fix, elapsed time alone does not restore dispatchability.
`getWorkerAvailability` returns the current server snapshot. Android stores the server pause deadline in
DataStore for display/restart reconciliation, applies the local pause before starting GPS publication,
then reconciles with the callable snapshot. Its publisher uses a monotonic deadline while the process is
alive and requests a new location fix after expiry. The UI pause controls are separate from turning the
worker's availability consent off.

**Executed backend evidence:** Functions TypeScript build, lint, freshness guard and test suite passed
(2,983/2,983); the targeted matching/acceptance/contact suite passed 75/75. The executed tests include
bounded duration, server-derived end, expiry boundary, fail-closed malformed markers, pre-score exclusion,
and rechecks at acceptance/contact. These are local Node tests; they do not establish Android, device, or
Firestore emulator behavior.

**Written but not executed / remaining verification:** the assembled callable handler tests cover persisted
pause state, location erasure, unchanged decline/stat counters, pause/publish transaction contention and
expiry followed by fresh publish. Firestore rules tests cover client refusal to forge server-owned pause
fields. Android JVM tests cover callable contracts, SessionManager restart persistence and pause-expiry
publishing. None of those emulator/rules/Android tests has run here: no Firestore emulator was listening,
and the checked JDK/JBR and Android SDK installations are absent. Device runtime behavior—including a
fresh GPS fix after an elapsed pause and restored dispatch eligibility—remains unverified. Keep REM-125
open until those integration checks pass; do not infer delivery or eligibility from source inspection.


## 2026-11-24 — REM-132 general support tickets (IN_PROGRESS)

The REM-132 accepted scope is: a person submits a subject and description and receives a separate
support reference; ticket status and replies are tracked; a customer reply cannot silently reopen a closed
ticket; support remains separate from bug reports, improvement suggestions, disputes and incidents; and
authorized operator actions are audited. REM-132 is IN_PROGRESS, not DONE.

**Implemented in the repository:** server-owned `support_tickets` and nested messages; `SUP` references;
owner-only customer list/detail/reply/create callables; a dedicated operator queue/detail/update path;
explicit operator status transitions; and transactional operator action audit rows that exclude message
text. Queue, detail and update callables require `support.ticket.manage`; the support role receives that
capability without gaining payment, KYC-document or private-message authority. Direct client access to
tickets, messages, operator actions, idempotency records and reference sequences is denied by Firestore
rules. Composite customer-list and operator-queue indexes are declared. The Android typed client and customer
support centre remain connected; the former capability-gated operator queue/detail sheet is no longer
composed on the current customer/worker-only branch. Operator callables remain capability-gated and audited. The separate web direction is selected, and a limited read-only prototype now surfaces a minimized support queue for engineering review; ticket-update workflows, approved architecture/access, and named operator authorization remain pending. REM-132 stays IN_PROGRESS.

**Workflow rules:** statuses are `OPEN`, `IN_PROGRESS`, `WAITING_FOR_USER` and terminal `CLOSED`. A
customer reply may move a non-closed ticket to `OPEN`; it is refused for closed or malformed statuses.
Operator replies preserve the current status, while status changes are separate explicit actions. Request
and action IDs are actor-scoped and hashed before persistence. Text is bounded, cleaned and redacted on the
server; the ticket reference is for tracking, never authorization.

**Executed evidence:** Functions TypeScript build and lint passed; the full Functions suite passed 2,983/2,983.
A focused seven-file related Functions run passed 105/105, including the support callable flow, content
policy, capability, audit and separate case-boundary checks. Capability parity, enforcement and audit guards
passed; callable handler/contract and ViewModel reachability checks passed; the Firestore index guard covered
all 26 required composite queries; Android resource/localization and capability-gating source guards passed.

**Not executed / remaining:** Firestore rules emulator coverage is written but not run. Android parser tests
are written; the customer support UI remains source-wired, while the native operator queue UI has been
removed from the current customer/worker-only branch. Android compilation, JVM/UI tests and device
verification did not run because Java/JDK and Android SDK are absent. No separate dashboard architecture,
deployment or provisioning is established. No ticket retention duration is selected by this implementation;
review the applicable retention policy before production use. Keep REM-132 open until remaining verification
and the operator-surface product decision are resolved.
